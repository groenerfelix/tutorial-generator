import os

PROMPTS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "prompts") + os.sep

# NOTE: the following legacy prompts are still in the directory but not used anymore 
# - single_prompt is a combination of tutorial_generator and website_generator
# - website_critic is a combination of visual_critic and code_critic

with open(PROMPTS_DIR + "template.html", "r", encoding="utf-8") as f:
    _html_template = f.read()

with open(PROMPTS_DIR + "tutorial_generator.md", "r", encoding="utf-8") as f:
    _tutorial_generator_prompt = f.read()

with open(PROMPTS_DIR + "website_generator.md", "r", encoding="utf-8") as f:
    _website_generator_prompt = f.read()

with open(PROMPTS_DIR + "visual_critic.md", "r", encoding="utf-8") as f:
    _visual_critic_prompt = f.read()

with open(PROMPTS_DIR + "pedagogical_critic.md", "r", encoding="utf-8") as f:
    _pedagogical_critic_prompt = f.read()

with open(PROMPTS_DIR + "code_critic.md", "r", encoding="utf-8") as f:
    _code_critic_prompt = f.read()

with open(PROMPTS_DIR + "website_fixer.md", "r", encoding="utf-8") as f:
    _website_fixer_prompt = f.read()


def get_tutorial_generator_prompt(topic: str, user_info: str = "") -> str:
    return _tutorial_generator_prompt.format(
        topic = topic, 
        user_info = user_info
        )

def get_website_generator_prompt(tutorial_plan: str) -> str:
    return _website_generator_prompt.format(
        tutorial_plan = tutorial_plan, 
        html_template = _html_template
        )

def get_visual_critic_prompt() -> str:
    return _visual_critic_prompt

def get_pedagogical_critic_prompt() -> str:
    return _pedagogical_critic_prompt

def get_code_critic_prompt(html_code: str, error_messages: str = "") -> str:
    return _code_critic_prompt.format(
        html_code = html_code, 
        error_messages = error_messages
        )

def get_website_fixer_prompt(critic_report: str, html_code: str) -> str:
    """
    NOTE: critic_report should be the combined report from all critics with level-2 headings inserted before calling this function
    """
    return _website_fixer_prompt.format(
        critic_report = critic_report, 
        html_code = html_code
        )