from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
from langchain_core.messages import HumanMessage, AIMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI

import db as dbmod
import analytics_sdk
from tools import check_syntax, check_html_runtime, extract_html_block, extract_content
import prompt_manager
from task_tracker import tracker

from functools import wraps
from typing import Callable, Any, Literal
import logging
import re
from html import unescape
from PIL import Image
import base64
from io import BytesIO
from typing import TypedDict
import time
import os
import uuid

ROOT_DIR = os.path.join(os.path.dirname(__file__), "..")
PAGES_DIR = os.path.join(ROOT_DIR, "tutorials")
TEMP_DIR = os.path.join(ROOT_DIR, "temp")
logger = logging.getLogger(__name__)

google_llm = ChatGoogleGenerativeAI(
    api_key = os.getenv("GEMINI"),
    model = "gemini-3-flash-preview",
    temperature = 0,
    max_tokens = None,
    max_retries = 1,
    timeout = 300,
)

openai_llm = ChatOpenAI(
    api_key=os.getenv("OPENAI"),
    model="gpt-5.1",
    temperature = 0,
    max_tokens = None,
    max_retries = 1,
    timeout = 300,
)

openai_llm_mini = ChatOpenAI(
    api_key=os.getenv("OPENAI"),
    model="gpt-5-mini",
    temperature = 0,
    max_tokens = None,
    max_retries = 1,
    timeout = 300,
)

class State(TypedDict):
    project_id: str
    topic: str
    title: str
    tagline: str
    user_info: str
    tutorial_plan: str
    code: str
    runtime_errors: str
    syntax_errors: str
    visual_critic_report: str
    code_critic_report: str
    pedagogical_critic_report: str
    iteration: int
    result: str
    trace_id: str
    generation_span_id: str | None


def get_analytics_details(state: dict, result: dict | None = None) -> dict[str, Any]:
    """Build the safe metadata sent with generation spans and exception events.

    Args:
        state: Current LangGraph state.
        result: Optional node result dictionary.

    Returns:
        JSON-serializable analytics details.
    """
    details:dict[str, Any] = {}  # Example: {"project_id": "sql_injections"}

    if state.get("project_id"):
        details["project_id"] = state["project_id"]

    if state.get("iteration") is not None:
        details["iteration"] = state["iteration"]

    if result and result.get("result"):
        details["result"] = result["result"]

    return details


def is_analytics_exception_logged(error: BaseException) -> bool:
    return bool(getattr(error, "_analytics_logged", False))


def log_runtime_exception(
        location: str,
        error: BaseException,
        state: dict | None = None,
        trace_id: str | None = None,
        details: dict[str, Any] | None = None
    ) -> None:
    """Send one runtime exception event and mark it as logged.

    Args:
        location: Stable backend location where the exception happened.
        error: Exception object to send.
        state: Optional LangGraph state used for trace and safe details.
        trace_id: Optional explicit trace id.
        details: Optional safe details to merge into state details.

    Returns:
        None.
    """
    event_details = get_analytics_details(state = state or {})

    if details:
        event_details.update(details)

    analytics_sdk.log_exception(
        location = location,
        error = error,
        trace_id = trace_id or (state or {}).get("trace_id"),
        details = event_details
    )
    setattr(error, "_analytics_logged", True)


def trace_agent_step(
        code: str,
        location: str
    ) -> Callable[[Callable[[dict], dict]], Callable[[dict], dict]]:
    """Create a decorator that traces one LangGraph agent step.

    Args:
        code: Low-cardinality span code.
        location: Stable location used for exception events.

    Returns:
        Decorator for a LangGraph node function.
    """
    def decorate(func: Callable[[dict], dict]) -> Callable[[dict], dict]:
        @wraps(func)
        def wrapper(state: dict) -> dict:
            span = analytics_sdk.start_span(
                code = code,
                trace_id = state.get("trace_id"),
                parent_span_id = state.get("generation_span_id")
            )

            try:
                result = func(state)
            except Exception as e:
                analytics_sdk.end_span(
                    span = span,
                    status = "failure",
                    details = get_analytics_details(state = state)
                )

                if not is_analytics_exception_logged(error = e):
                    log_runtime_exception(
                        location = location,
                        error = e,
                        state = state
                    )

                raise

            analytics_sdk.end_span(
                span = span,
                status = "success",
                details = get_analytics_details(
                    state = state,
                    result = result
                )
            )
            return result

        return wrapper

    return decorate


def generate_LLM_response(
        prompt: str, 
        image_path: str = None, 
        agent_name: str = "unknown", 
        state: dict | None = None, 
        llm_provider: Literal["google", "openai", "openai_mini"] = "google"
    ) -> str:

    start_time = time.time()
    logger.info("Starting generation for %s of project %s", agent_name, state["project_id"])

    if  llm_provider == "openai":
        llm = openai_llm
    elif llm_provider == "openai_mini":
        llm = openai_llm_mini
    else:
        llm = google_llm

    try:
        if image_path:
            image = Image.open(image_path)
            buf = BytesIO()
            # Prefer PNG if image has alpha/transparency, otherwise use JPEG
            fmt = "PNG" if image.mode in ("RGBA", "LA") or (image.mode == "P" and image.info.get("transparency")) else "JPEG"
            image.save(buf, format=fmt)
            b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
            mime = "image/png" if fmt == "PNG" else "image/jpeg"

            response:AIMessage = llm.invoke([
                HumanMessage(content=[
                    {"type": "text", "text": prompt},
                    {
                        "type": "image",
                        "mime_type": mime,
                        "base64": b64,
                    }
                    # {"type": "image_url", "image_url": {"url": image_path} } # cannot load local; workaround could be to access these static assets
                ])
            ])
        else:
            response:AIMessage = llm.invoke(prompt)

        filename = state["project_id"] + "_logs.md"
        with open(os.path.join(TEMP_DIR, filename), "a", encoding="utf-8") as f:
            f.write(response.text + "\n\n\n\n")

    except Exception as e:
        logger.exception("Error generating LLM response. State: %s", state)
        log_runtime_exception(
            location = "backend.generator.llm",
            error = e,
            state = state,
            details = {"agent": agent_name}
        )
        # Log error to database
        project_id = state.get("project_id") if state else None
        if project_id:
            context = f"Agent: {agent_name}, Prompt : {prompt}"
            dbmod.save_error(project_id, f"LLM API error: {str(e)}", context)
        raise

    refused = response.additional_kwargs.get("refusal", None)
    if refused:
        logger.error("LLM refused to generate response: %s. State: %s", refused, state)
        # Log refusal to database
        project_id = state.get("project_id") if state else None
        if project_id:
            context = f"Agent: {agent_name}, Prompt : {prompt}"
            dbmod.save_error(project_id, f"LLM refused to generate response: {refused}", context)
        error = Exception(f"LLM refused to generate response: {refused}")
        log_runtime_exception(
            location = "backend.generator.llm_refusal",
            error = error,
            state = state,
            details = {"agent": agent_name}
        )
        raise error

    # write response and metadata to project logs
    # metadata = response.response_metadata or {} # this contains finish reason etc
    metadata = response.usage_metadata or {} # this contains token info
    
    time_taken = time.time() - start_time
    logger.info(
        "Finished generation for %s in project %s in %.2f seconds",
        agent_name,
        state.get("project_id", "unknown"),
        time_taken,
    )

    # If state has project_id and iteration info, try to save an Iteration record
    try:
        project_id = state.get("project_id") if state else None
        iteration = state.get("iteration", 0) if state else 0
        # response.response_metadata may contain token usage
        input_tokens = metadata.get("input_tokens")
        output_tokens = metadata.get("output_tokens")
        total_tokens = metadata.get("total_tokens")
        input_token_details = metadata.get("input_token_details", {})
        output_token_details = metadata.get("output_token_details", {})
        reasoning_tokens = output_token_details.get("reasoning_tokens")
        cached_tokens = input_token_details.get("cached_tokens")
        if project_id:
            dbmod.save_iteration(
                project_id = project_id,
                iteration_index = iteration,
                step = agent_name,
                input_tokens = input_tokens,
                output_tokens = output_tokens,
                reasoning_tokens = reasoning_tokens,
                time_taken = time_taken,
            )
    except Exception as e:
        # non-fatal if db save fails
        logger.warning("Failed to save iteration info to database", exc_info = True)
        log_runtime_exception(
            location = "backend.generator.save_iteration",
            error = e,
            state = state,
            details = {"agent": agent_name}
        )
        pass

    # return response.content
    return response.text




@trace_agent_step(
    code = "generate-plan",
    location = "backend.generator.generate_tutorial_plan"
)
def generate_tutorial_plan(state: dict) -> dict:
    project_id = state["project_id"]
    tracker.start_step(project_id, "Generate Plan")
    
    prompt = prompt_manager.get_tutorial_generator_prompt(state["topic"], state["user_info"])
    response = generate_LLM_response(
        prompt, 
        agent_name = "Tutorial Generator", 
        state = state,
        llm_provider = "google"
    )
    
    tracker.complete_step(project_id, "Generate Plan")
    return {"tutorial_plan": response}


@trace_agent_step(
    code = "build-website",
    location = "backend.generator.generate_website"
)
def generate_website(state: dict) -> dict:
    project_id = state["project_id"]
    tracker.start_step(project_id, "Build Website")
    
    prompt = prompt_manager.get_website_generator_prompt(state["tutorial_plan"])
    response = generate_LLM_response(
        prompt, 
        agent_name = "Website Generator", 
        state = state,
        llm_provider = "google"
    )
    code = extract_html_block(response)

    tracker.complete_step(project_id, "Build Website")
    return {"code": code, "iteration": 1}


@trace_agent_step(
    code = "fix-issues",
    location = "backend.generator.fix_code"
)
def fix_code(state: dict) -> dict:
    project_id = state["project_id"]
    iteration = state.get("iteration", 1)
    
    # Start the fixing step
    
    fixing_step_name = f"Fixing Issues #{iteration}" if iteration > 1 else "Fixing Issues"
    tracker.start_step(project_id, fixing_step_name)
    
    critic_report = "## Code Critic Report\n\n" + state["code_critic_report"] + "\n\n"
    critic_report += "## Visual Critic Report\n\n" + state["visual_critic_report"] + "\n\n" 
    critic_report += "## Pedagogical Critic Report\n\n" + state["pedagogical_critic_report"] + "\n\n"
    
    prompt = prompt_manager.get_website_fixer_prompt(critic_report, state["code"])

    fixed = generate_LLM_response(
        prompt, 
        agent_name = f"Website Fixer {iteration}", 
        state = state, 
        llm_provider = "openai" # used to be gemini but often timed out
    )

    fixed = extract_html_block(fixed)

    filepath = os.path.join(TEMP_DIR, f"{state['project_id']}_v{iteration}.html")
    with open(filepath, "w", encoding = "utf-8") as f:
        f.write(fixed)

    tracker.complete_step(project_id, fixing_step_name)
    
    return {"code": fixed, "iteration": iteration + 1}


@trace_agent_step(
    code = "visual-review",
    location = "backend.generator.visual_review"
)
def visual_review(state: dict) -> dict:
    """
    Takes the screenshot and prompts the LLM to review the UI/UX of the site.
    """

    visual_reviewer_step_name = f"Visual Reviewer #{state['iteration']}" if state['iteration'] > 1 else "Visual Reviewer"
    tracker.start_step(state["project_id"], visual_reviewer_step_name)

    screenshot_src = os.path.join(TEMP_DIR, f"{state['project_id']}.png")

    prompt = prompt_manager.get_visual_critic_prompt()
    
    critic_report = generate_LLM_response(
        prompt, 
        agent_name = f"Visual Critic {state['iteration']}", 
        state = state, 
        image_path = screenshot_src,
        llm_provider = "openai_mini"
    )

    if critic_report.strip().lower().endswith("yes"):
        tracker.complete_step(state["project_id"], visual_reviewer_step_name)
    else:
        tracker.complete_step(state["project_id"], visual_reviewer_step_name, new_description="We found critical issues with the visual design and usability.")

    return {"visual_critic_report": critic_report}


@trace_agent_step(
    code = "pedagogical-review",
    location = "backend.generator.pedagogical_review"
)
def pedagogical_review(state: dict) -> dict:
    """
    Takes the screenshot and prompts the LLM to review the pedagogical quality of the site.
    """

    pedagogical_reviewer_step_name = f"Pedagogical Reviewer #{state['iteration']}" if state['iteration'] > 1 else "Pedagogical Reviewer"
    tracker.start_step(state["project_id"], pedagogical_reviewer_step_name)

    screenshot_src = os.path.join(TEMP_DIR, f"{state['project_id']}.png")

    prompt = prompt_manager.get_pedagogical_critic_prompt()
    
    critic_report = generate_LLM_response(
        prompt, 
        agent_name = f"Pedagogical Critic {state['iteration']}", 
        state = state, 
        image_path = screenshot_src,
        llm_provider = "openai_mini"
    )

    if critic_report.strip().lower().endswith("yes"):
        tracker.complete_step(state["project_id"], pedagogical_reviewer_step_name)
    else:
        tracker.complete_step(state["project_id"], pedagogical_reviewer_step_name, new_description="We found critical issues with the application of pedagogical principles.")

    return {"pedagogical_critic_report": critic_report}


@trace_agent_step(
    code = "code-review",
    location = "backend.generator.code_review"
)
def code_review(state: dict) -> dict:
    """
    Takes the code and console outputs and prompts the LLM to review the code for critical, production breaking errors.
    """

    code_reviewer_step_name = f"Code Reviewer #{state['iteration']}" if state['iteration'] > 1 else "Code Reviewer"

    tracker.start_step(state["project_id"], code_reviewer_step_name)
    
    error_messages = state["syntax_errors"] + "\n\n" + state["runtime_errors"]

    prompt = prompt_manager.get_code_critic_prompt(
        html_code = state["code"],
        error_messages = error_messages
    )
    
    critic_report = generate_LLM_response(
        prompt, 
        agent_name = f"Code Critic {state['iteration']}", 
        state = state,
        llm_provider = "openai"
    )

    if critic_report.strip().lower().endswith("yes"):
        tracker.complete_step(state["project_id"], code_reviewer_step_name)
    else:
        tracker.complete_step(state["project_id"], code_reviewer_step_name, new_description="We found critical issues in the code.")
    
    return {"code_critic_report": critic_report}


@trace_agent_step(
    code = "prepare-reviews",
    location = "backend.generator.prep_review"
)
def prep_review(state: dict) -> dict:
    """
    Takes the code, runs eslint and playwright to generate console outputs and a screenshot.
    """
    project_id = state["project_id"]
    iteration = state.get("iteration", 1)
    
    # Start the review step for this iteration
    reviewer_step_name = f"Preparing Reviews #{iteration}" if iteration > 1 else "Preparing Reviews"
    tracker.start_step(project_id, reviewer_step_name)

    filepath = os.path.join(PAGES_DIR, f"{state['project_id']}.html")
    with open(filepath, "w", encoding = "utf-8") as f:
        f.write(state["code"])

    syntax_errors = check_syntax(filepath = filepath)

    res = check_html_runtime(html_filepath= filepath, img_filepath=os.path.join(TEMP_DIR, f"{state['project_id']}.png"))
    runtime_errors = "\n\n".join(res)

    tracker.complete_step(project_id, reviewer_step_name)

    return {"syntax_errors": syntax_errors, "runtime_errors": runtime_errors}


def merge_reviews(state: dict) -> dict:
    """
    Checks whether either visual and code reviews found critical issues.
    """

    visual_critic_ok = state["visual_critic_report"].strip().lower().endswith("yes")
    code_critic_ok = state["code_critic_report"].strip().lower().endswith("yes")
    predagogical_critic_ok = state["pedagogical_critic_report"].strip().lower().endswith("yes")

    logger.info(
        "Result of critics in project %s: visual_critic_ok=%s, code_critic_ok=%s, predagogical_critic_ok=%s",
        state["project_id"],
        visual_critic_ok,
        code_critic_ok,
        predagogical_critic_ok,
    )

    result = "error"

    if not state["syntax_errors"].strip() and visual_critic_ok and code_critic_ok and predagogical_critic_ok:
        # NOTE: consider whether these are too strict. E.g., we are already not checking for runtime errors anymore
        result = "success"

    code = state["code"]
    content = extract_content(code)

    if "title" in content and content["title"].strip():
        title = content["title"]
    elif "title" in state and state["title"].strip():
        title = state["title"]
    else:
        title = state["topic"].title()
    
    if "tagline" in content and content["tagline"].strip():
        tagline = content["tagline"]
    elif "tagline" in state and state["tagline"].strip():
        tagline = state["tagline"]
    else:
        tagline = ""
    
    
    filepath = os.path.join(PAGES_DIR, f"{state['project_id']}.html")
    with open(filepath, "w", encoding = "utf-8") as f:
        f.write(code)

    return {"result": result, "code": code, "title": title, "tagline": tagline}



def decide_outcome(state: dict) -> str:
    """
    At the end of the chain, decide whether to go for another iteration
    """
    project_id = state["project_id"]
    iteration = state.get("iteration", 1)
    
    if state["result"] == "success":
        return "finish"
    if iteration < 3:
        state["result"] = "error"
        # Add steps for the next fix iteration
        next_iter = iteration + 1
        fixing_step_name = f"Fixing Issues #{iteration}" if iteration > 1 else "Fixing Issues" 
        tracker.add_step(project_id, fixing_step_name, "Applying fixes based on review feedback", 45)
        tracker.add_step(project_id, f"Preparing Reviews #{next_iter}", "Simulating website and taking screenshots", 60)
        tracker.add_step(project_id, f"Code Reviewer #{next_iter}", "Checking the code for errors", 60)
        tracker.add_step(project_id, f"Visual Reviewer #{next_iter}", "Testing usability", 30)
        tracker.add_step(project_id, f"Pedagogical Reviewer #{next_iter}", "Assessing learning goals", 45)
        return "iterate"
    state["result"] = "failure"
    return "finish"
    


graph = StateGraph(State)

graph.add_node("Tutorial Planner", generate_tutorial_plan)
graph.add_node("Website Generator", generate_website)
graph.add_node("preparing reviews", prep_review)
graph.add_node("Visual Critic", visual_review)
graph.add_node("Code Critic", code_review)
graph.add_node("Pedagogical Critic", pedagogical_review)
graph.add_node("combining reviews", merge_reviews)
graph.add_node("Code Fixer", fix_code)
graph.set_entry_point("Tutorial Planner")
graph.add_edge("Tutorial Planner", "Website Generator")
graph.add_edge("Website Generator", "preparing reviews")
graph.add_edge("preparing reviews", "Visual Critic")
graph.add_edge("preparing reviews", "Code Critic")
graph.add_edge("preparing reviews", "Pedagogical Critic")
graph.add_edge(
    ["Visual Critic", "Code Critic", "Pedagogical Critic"], 
    "combining reviews"
)
graph.add_conditional_edges("combining reviews", decide_outcome,
    {"finish": END, "iterate": "Code Fixer"}
)
graph.add_edge("Code Fixer", "preparing reviews")

app = graph.compile(checkpointer = MemorySaver())

def generate(
        topic: str,
        user_info: str = "",
        project_id: str = "",
        trace_id: str | None = None
    ):
    # Provide the checkpointer with a required configurable key.
    logger.info("# # # Generating project: %s # # #", project_id)
    generation_trace_id = trace_id or analytics_sdk.generate_trace_id()
    generation_span = analytics_sdk.start_span(
        code = "tutorial-generation",
        trace_id = generation_trace_id
    )
    span_status = "failure"
    span_details = {"project_id": project_id}

    try:
        thread_id = project_id or str(uuid.uuid4())
        config = {"configurable": {"thread_id": thread_id}}

        # Create the project in the task tracker and add initial steps
        tracker.create_project(project_id)
        tracker.add_step(project_id, "Generate Plan", "Generating the tutorial plan and structure", 30)
        tracker.add_step(project_id, "Build Website", "Generating the website code", 45)
        tracker.add_step(project_id, "Preparing Reviews", "Simulating website and taking screenshots", 60)
        tracker.add_step(project_id, "Code Reviewer", "Checking the code for errors", 60)
        tracker.add_step(project_id, "Visual Reviewer", "Testing usability", 30)
        tracker.add_step(project_id, "Pedagogical Reviewer", "Assessing learning goals", 40)

        # Pass the config into app.invoke so the MemorySaver checkpointer has the necessary keys.
        result = app.invoke(
            {
                "topic": topic, 
                "user_info": user_info, 
                "project_id": project_id, 
                "trace_id": generation_trace_id,
                "generation_span_id": generation_span.id if generation_span else None,
            },
            config = config
        )
        
        # Clean up the project from the tracker (this also sends "finished" event)
        tracker.delete_project(project_id)

        span_status = "success"
        span_details["result"] = result.get("result", "unknown")
        return result
    except Exception as e:
        logger.exception("Error during generation")
        if not is_analytics_exception_logged(error = e):
            log_runtime_exception(
                location = "backend.generator.generate",
                error = e,
                trace_id = generation_trace_id,
                details = span_details
            )
        # Log generation error to database
        if project_id:
            context = f"Topic: {topic}, User info: {user_info}"
            dbmod.save_error(project_id, f"Generation error: {str(e)}", context)
            # Abort and clean up (sends "aborted" event to subscribers)
            tracker.abort_project(project_id)
        raise
    finally:
        analytics_sdk.end_span(
            span = generation_span,
            status = span_status,
            details = span_details
        )

if __name__ == "__main__":

    # TOPIC = "basic arithmetic in binary"
    # USER_INFO = "business student getting into programming"
    TOPIC = "SQL injections"
    USER_INFO = ""


    logger.info("%s", app.get_graph().draw_mermaid())

    png = app.get_graph().draw_mermaid_png()
    out_path = "graph.png"
    with open(out_path, "wb") as f:
        f.write(png)
    logger.info("Saved graph image to %s", out_path)

    project_id = TOPIC.replace(" ", "_").lower()

    generate(
        topic = TOPIC,
        user_info = USER_INFO,
        project_id = project_id,
    )
