from fastapi import FastAPI, HTTPException, BackgroundTasks, Header
from fastapi.responses import HTMLResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from contextlib import asynccontextmanager
from task_tracker import tracker
from pydantic import BaseModel
from datetime import datetime, timezone
import db as dbmod
import generator
import hashlib
import asyncio
import random
import json
import os
import re

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJ_ROOT = os.path.abspath(os.path.join(BASE_DIR, ".."))
PROJECTS_DIR = os.path.join(PROJ_ROOT, "tutorials")
FRONTEND_DIR = os.path.join(PROJ_ROOT, "frontend")
DIST_DIR = os.path.join(PROJ_ROOT, "dist")

DB_PATH = os.path.join(BASE_DIR, "projects.db")

# Admin password for sensitive actions (increase daily project limit, delete project)
# To generate a hash: hashlib.sha256((ADMIN_PASSWORD_SALT + "your_password").encode()).hexdigest()
ADMIN_PASSWORD_SALT = "tutorial_gen_salt_2026"
ADMIN_PASSWORD_HASH = "6b5b267acaa3a92009dd5e1e538330217cf011706590bd15ba9e2f50c9e282f0"  # replace with a secure hash

PROJECTS_DAILY_LIMIT = 20

def verify_admin_password(password: str) -> bool:

    """Verify provided admin password against configured hash."""
    if not password:
        return False
    computed_hash = hashlib.sha256((ADMIN_PASSWORD_SALT + password).encode()).hexdigest()
    return computed_hash == ADMIN_PASSWORD_HASH

class GenerateRequest(BaseModel):
    topic: str
    user_info: str | None = ""


class EditProjectRequest(BaseModel):
    title: str | None = None
    topic: str | None = None
    user_info: str | None = None

class AdjustLimitRequest(BaseModel):
    amount: int


def init_db():
    dbmod.init_db()


def list_projects():
    # TODO: add filters for user, visibility, status etc
    rows = dbmod.list_projects()
    return rows
    out = []
    for r in rows:
        rr = dict(r)
        folder = None
        # Prefer an explicit stored path if present; otherwise, fall back to PROJECTS_DIR/<project_id>
        try:
            ppath = r.get('path') if isinstance(r.get('path'), str) else None
            if ppath and os.path.exists(ppath):
                folder = os.path.basename(ppath)
            else:
                # fallback: if a folder exists under PROJECTS_DIR with project_id, use that
                candidate = os.path.join(PROJECTS_DIR, r.get('project_id'))
                if os.path.exists(candidate):
                    folder = r.get('project_id')
        except Exception:
            folder = None

        # remove any stored path field if present; keep tagline in output
        rr.pop('path', None)
        rr['page_url'] = page_url
        rr['screenshot_url'] = screenshot_url
        out.append(rr)
    return out


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup actions
    init_db()
    # Set the event loop on the task tracker for thread-safe publishing
    try:
        loop = asyncio.get_running_loop()
        tracker.set_event_loop(loop)
    except Exception:
        pass

    yield

# create app with lifespan
app = FastAPI(lifespan = lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins = ["*"],
    allow_credentials = False,
    allow_methods = ["*"],
    allow_headers = ["*"],
)


@app.post("/generate")
def generate(req: GenerateRequest, background_tasks: BackgroundTasks):
    topic:str = req.topic.strip()
    user_info: str = (req.user_info or "").strip()
    if not topic:
        raise HTTPException(status_code = 400, detail = "Topic is required")

    # Rate limiting: check today's project count against configured daily limit
    try:
        todays_projects = dbmod.get_todays_projects_count()
    except Exception:
        raise HTTPException(status_code = 500, detail = "Error checking daily project limit")

    if todays_projects >= PROJECTS_DAILY_LIMIT:
        # Return detailed payload so frontend can show counts
        raise HTTPException(status_code = 429, detail = {
            "message": "Shared free daily project limit reached",
            "today_count": todays_projects,
            "limit": PROJECTS_DAILY_LIMIT,
        })

    def _safe_alnum(name: str) -> str:
        s = (name or "").strip()
        # replace any non-alphanumeric character with underscore
        s = re.sub(r'[^A-Za-z0-9]', '_', s)
        s = re.sub(r'_+', '_', s)
        return s.lower()

    project_id = _safe_alnum(topic)
    i = 1

    while dbmod.get_project(project_id):
        # avoid collisions by appending _2, _3, ... if needed
        i += 1
        project_id = f"{_safe_alnum(topic)}_{i}"

    dbmod.save_project(
        project_id = project_id, 
        title = topic.title(), 
        topic = topic, 
        user_info = user_info, 
        tagline = "Generating project...", 
        user = "guest", 
        status = "pending"
    )

    # start generation in background thread and immediately return
    def _bg_run(topic:str, user_info:str, project_id:str):
        try:
            result = generator.generate(topic = topic, user_info = user_info, project_id = project_id)
            success = result.get('result', 'failure')
            print(f"Generation finished for project {project_id} with result: {result}")

            title = result.get('title') or topic.title()
            tagline = result.get('tagline') or "A step-by-step tutorial."

            # Map result to status: success -> public, failure -> failure
            status = "public" if success == "success" else "failure"

            # store project in database
            dbmod.save_project(
                project_id = project_id,
                title = title, 
                topic = topic,
                user_info = user_info, 
                tagline = tagline, 
                user = "guest", 
                status = status
            )
        except Exception as e:
            # Save project with failure status on error
            dbmod.save_project(
                project_id = project_id, 
                title = topic.title(), 
                topic = topic, 
                user_info = user_info, 
                tagline = "", 
                user = "guest",
                status = "fatal"
            )

    background_tasks.add_task(_bg_run, topic, user_info, project_id)

    return {"status": "started", "project_id": project_id}


@app.post("/mock")
def mock_generate(background_tasks: BackgroundTasks):
    """Start a mock generation process for testing the tracking system."""
    project_id = f"test_project"
    dbmod.save_project("test_project", "Test Project", "Testing", "User info here", "A sample tagline", "guest", "pending")
    
    def _bg_mock(project_id: str):
        tracker.run_mock(project_id, duration = 30)
        status = "fatal" if random.random() < 0.1 else "failure" if random.random() < 0.5 else "public"    
        dbmod.save_project(
            project_id = project_id, 
            title = "Test Project", 
            topic = "Testing", 
            user_info = "User info here", 
            tagline = "A sample tagline", 
            user = "guest", 
            status = status
        )
    
    background_tasks.add_task(_bg_mock, project_id)
    return {"status": "started", "project_id": project_id}


@app.get("/projects")
def projects():
    return list_projects()


@app.get("/project/{project_id}/iterations")
def project_iterations(project_id: str):
    p = dbmod.get_project(project_id)
    if not p:
        raise HTTPException(status_code = 404, detail = 'Project not found')
    rows = dbmod.get_iterations(project_id)
    return {"project_id": project_id, "iterations": rows}


@app.get('/iterations')
def all_iterations():
    """Return all iterations across projects for inspection/debugging."""
    rows = dbmod.get_all_iterations()
    return {"count": len(rows), "iterations": rows}


@app.get('/projects/summary')
def projects_summary():
    """Return per-project aggregated summary (iterations, total_tokens, total_time) joined with project metadata."""
    rows = dbmod.get_projects_summary()
    return rows


@app.get('/token_stats_all')
def token_stats_all():
    """Return aggregated token/time stats per agent across all projects."""
    stats = dbmod.get_token_stats_all()
    return {"stats": stats}


@app.post('/adjust_projects_limit')
def adjust_projects_limit(req: AdjustLimitRequest, x_admin_password: str = Header(None)):
    """Increase the daily projects limit by `amount`. Requires admin password header `X-Admin-Password`."""
    if not verify_admin_password(x_admin_password or ""):
        raise HTTPException(status_code = 401, detail = "Invalid admin password")
    try:
        global PROJECTS_DAILY_LIMIT
        PROJECTS_DAILY_LIMIT = max(0, PROJECTS_DAILY_LIMIT + int(req.amount))
    except Exception as e:
        raise HTTPException(status_code = 500, detail = str(e))
    return {"status": "ok", "new_limit": PROJECTS_DAILY_LIMIT}


@app.get('/status')
def get_status():
    """Return system status including today's iteration count and login state."""
    todays_iterations = dbmod.count_todays_iterations()
    # TODO: implement real login state check
    user = "guest"
    # include projects today and the configured daily projects limit
    try:
        todays_projects = dbmod.get_todays_projects_count()
    except Exception:
        todays_projects = -1  # indicate error in checking
    projects_limit = PROJECTS_DAILY_LIMIT

    return {
        "todays_iterations": todays_iterations,
        "todays_projects": todays_projects,
        "projects_daily_limit": projects_limit,
        "user": user,
    }

# background progress tracker (update subscription endpoint)
@app.get("/status/{project_id}")
def get_project_status(project_id: str):
    p = dbmod.get_project(project_id)
    if not p:
        raise HTTPException(status_code = 404, detail = "Project not found")
    return p


@app.get("/tracking/{project_id}")
async def tracking(project_id: str):
    """
    SSE stream for client to receive generator progress messages for project_id.
    Frontend should connect with fetch or EventSource to /tracking/{project_id}.
    """
    # Subscribe to updates via task_tracker
    q = tracker.subscribe(project_id)
    
    KEEPALIVE_INTERVAL = 15  # seconds

    async def event_generator():
        try:
            # Send connected event with current project state
            project_state = tracker.get_project_state(project_id)
            now = datetime.now(timezone.utc).isoformat()
            yield f"data: {json.dumps({'event': 'connected', 'project': project_state, 'now': now})}\n\n"
            
            while True:
                try:
                    # wait for a message, but time out to send keepalive if idle
                    msg = await asyncio.wait_for(q.get(), timeout = KEEPALIVE_INTERVAL)
                    msg['now'] = datetime.now(timezone.utc).isoformat()
                    yield f"data: {json.dumps(msg)}\n\n"
                    
                    # Stop streaming when generation is finished
                    if msg.get("event") in ("finished", "error"):
                        break
                except asyncio.TimeoutError:
                    # send a comment line as keepalive (ignored by EventSource clients)
                    yield ":\n\n"
        finally:
            # cleanup subscriber
            tracker.unsubscribe(project_id, q)

    return StreamingResponse(event_generator(), media_type = "text/event-stream")


@app.get("/project/{project_id}", response_class=HTMLResponse)
def project_file(project_id: str):
    """
    This is to be called by the client when opening a project page. It returns the inner HTML content to be rendered inside the page frame.
    
    :param project_id: Description
    :type project_id: str
    """

    p = dbmod.get_project(project_id)
    if not p:
        raise HTTPException(status_code = 404, detail = "Project not found")

    index_path = os.path.join(PROJECTS_DIR, f'{project_id}.html')
    if not os.path.exists(index_path):
        raise HTTPException(status_code = 404, detail = "Project page not found")
    with open(index_path, 'r', encoding='utf-8') as f:
        return HTMLResponse(f.read())
    
# @app.get("/delete_project/{project_id}")
# def delete_project_endpoint_2(project_id: str, x_delete_password: str = Header(None)):
#     return delete_project_endpoint(project_id, x_delete_password)

@app.delete('/project/{project_id}')
def delete_project_endpoint(project_id: str, x_delete_password: str = Header(None)):
    """Delete a project from the Projects table (does not remove iterations or files).

    Requires X-Delete-Password header with the correct password.
    Returns 200 with a JSON message on success, 401 if password is wrong, or 404 if the project does not exist.
    """
    # Verify password first
    if not verify_admin_password(x_delete_password or ""):
        raise HTTPException(status_code = 401, detail = 'Invalid password')
    
    p = dbmod.get_project(project_id)
    if not p:
        raise HTTPException(status_code = 404, detail = 'Project not found')
    try:
        deleted = dbmod.delete_project(project_id)
    except Exception as e:
        raise HTTPException(status_code = 500, detail = str(e))
    if not deleted:
        # project existed according to get_project but delete reported no rows deleted
        raise HTTPException(status_code = 404, detail = 'Project not found')
    return {"status": "deleted", "project_id": project_id}


# Mount tutorials static files
app.mount("/tutorials", StaticFiles(directory = PROJECTS_DIR, html = True), name = "tutorials")

# Mount static assets (js, css, etc.) from dist
app.mount("/assets", StaticFiles(directory = os.path.join(DIST_DIR, "assets")), name = "assets")
app.mount("/images", StaticFiles(directory = os.path.join(DIST_DIR, "images")), name = "images")

# Catch-all route for SPA - serves index.html for any unmatched route
# This allows React Router to handle client-side routing
@app.get("/{full_path:path}")
async def serve_spa(full_path: str):
    """Serve the SPA index.html for all non-API routes."""
    index_path = os.path.join(DIST_DIR, "index.html")
    if os.path.exists(index_path):
        with open(index_path, 'r', encoding='utf-8') as f:
            return HTMLResponse(f.read())
    raise HTTPException(status_code = 404, detail = "Path not found")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host = "127.0.0.1", port = 8000)