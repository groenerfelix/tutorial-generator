import sqlite3
import os
from datetime import datetime, timezone, timedelta
import logging
import statistics

BASE_DIR = os.path.dirname(__file__)
PROJ_ROOT = os.path.abspath(os.path.join(BASE_DIR, ".."))
PROJECTS_DIR = os.path.join(PROJ_ROOT, "tutorials")
DB_PATH = os.path.join(PROJECTS_DIR, "projects.db")
logger = logging.getLogger(__name__)

# # Project status values
# pending: being generated
# public: passed QA and set to public
# private: passed QA but set to private by user
# failure: no pass on final QA (still viewable but private)
# fatal: unrecoverable error during generation (nothing to see)

def init_db():

    if not os.path.exists(DB_PATH):
        open(DB_PATH, "a").close()
        logger.info("Created database at %s", DB_PATH)

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    # Projects: project_id is the folder name (text primary key)
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS Projects (
            project_id TEXT PRIMARY KEY,
            title TEXT,
            topic TEXT,
            user_info TEXT,
            timestamp TEXT,
            tagline TEXT,
            user TEXT,
            status TEXT
        );
        """
    )

    # Iterations per project
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS Iterations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id TEXT,
            iteration_index INTEGER,
            step TEXT,
            input_tokens INTEGER,
            output_tokens INTEGER,
            reasoning_tokens INTEGER,
            time_taken REAL,
            timestamp TEXT
        );
        """
    )

    # Errors table for logging errors from generator
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS Errors (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id TEXT,
            timestamp TEXT,
            error TEXT,
            context TEXT
        );
        """
    )

def save_project(project_id: str, title: str, topic: str, user_info: str, tagline: str, user: str = "guest", status: str = "pending"):
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    ts = datetime.now(timezone.utc).isoformat()
    cur.execute(
        "INSERT OR REPLACE INTO Projects (project_id, title, topic, user_info, timestamp, tagline, user, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (project_id, title, topic, user_info, ts, tagline, user, status),
    )
    conn.commit()
    conn.close()


def save_iteration(project_id: str, iteration_index: int, step: str, input_tokens: int | None, output_tokens: int | None, reasoning_tokens: int | None, time_taken: float):
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    ts = datetime.now(timezone.utc).isoformat()
    cur.execute(
        "INSERT INTO Iterations (project_id, iteration_index, step, input_tokens, output_tokens, reasoning_tokens, time_taken, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (project_id, iteration_index, step, input_tokens, output_tokens, reasoning_tokens, time_taken, ts),
    )
    conn.commit()
    conn.close()


def get_iterations(project_id: str):
    """Return all iterations for a given project_id as list of dicts ordered by iteration_index."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute("SELECT * FROM Iterations WHERE project_id = ? ORDER BY iteration_index ASC", (project_id,))
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()
    return rows

def count_todays_iterations():
    """Return the count of iterations created in the past 24 hours."""
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    now = datetime.now(timezone.utc)
    yesterday = now - timedelta(days=1)
    cur.execute("SELECT COUNT(*) FROM Iterations WHERE timestamp >= ?", (yesterday.isoformat(),))
    count = cur.fetchone()[0]
    conn.close()
    return count


def get_todays_projects_count():
    """Return the count of projects created in the past 24 hours."""
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    now = datetime.now(timezone.utc)
    yesterday = now - timedelta(days=1)
    cur.execute("SELECT COUNT(*) FROM Projects WHERE timestamp >= ?", (yesterday.isoformat(),))
    count = cur.fetchone()[0]
    conn.close()
    return count


def update_project(project_id: str, title: str | None = None, topic: str | None = None, user_info: str | None = None, tagline: str | None = None, user: str | None = None, status: str | None = None):
    """Update project metadata fields (only non-None fields are updated). Returns True if row existed/updated."""
    if title is None and topic is None and user_info is None and tagline is None and user is None and status is None:
        return False
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    # build dynamic SET clause
    fields = []
    params = []
    if title is not None:
        fields.append("title = ?")
        params.append(title)
    if topic is not None:
        fields.append("topic = ?")
        params.append(topic)
    if user_info is not None:
        fields.append("user_info = ?")
        params.append(user_info)
    if tagline is not None:
        fields.append("tagline = ?")
        params.append(tagline)
    if user is not None:
        fields.append("user = ?")
        params.append(user)
    if status is not None:
        fields.append("status = ?")
        params.append(status)

    params.append(project_id)
    sql = f"UPDATE Projects SET {', '.join(fields)} WHERE project_id = ?"
    cur.execute(sql, params)
    updated = cur.rowcount
    conn.commit()
    conn.close()
    return updated > 0


def get_token_stats(project_id: str):
    """Compute per-agent token statistics for a project.

    - Agent is inferred from the `step` column (contains 'generator', 'critic', 'fixer', etc.).
    - total_tokens per iteration = (input_tokens or 0) + (output_tokens or 0) + (reasoning_tokens or 0)
    Returns a list of dicts: {agent: str, count: int, mean: float, stddev: float}
    """
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute("SELECT step, input_tokens, output_tokens, reasoning_tokens FROM Iterations WHERE project_id = ?", (project_id,))
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()

    # group totals by inferred agent
    groups: dict = {}

    def infer_agent(step: str) -> str:
        if not step:
            return 'other'
        s = step.lower()
        if 'generator' in s:
            return 'generator'
        if 'critic' in s:
            return 'critic'
        if 'fixer' in s or 'fix' in s:
            return 'fixer'
        # fallback: use first token
        first = s.split()[0]
        return first

    for r in rows:
        step = r.get('step') or ''
        agent = infer_agent(step)
        itoks = r.get('input_tokens') or 0
        otoks = r.get('output_tokens') or 0
        rtoks = r.get('reasoning_tokens') or 0
        total = (itoks or 0) + (otoks or 0) + (rtoks or 0)
        groups.setdefault(agent, []).append(total)

    out = []
    for agent, vals in groups.items():
        cnt = len(vals)
        try:
            mean_val = float(statistics.mean(vals)) if cnt else 0.0
        except statistics.StatisticsError:
            mean_val = 0.0
        try:
            std_val = float(statistics.stdev(vals)) if cnt > 1 else 0.0
        except statistics.StatisticsError:
            std_val = 0.0
        out.append({
            'agent': agent,
            'count': cnt,
            'mean': mean_val,
            'stddev': std_val,
        })

    # sort agents for stable order (generator first, critic, fixer, then others alphabetical)
    def sort_key(it):
        a = it['agent']
        order = {'generator': 0, 'critic': 1, 'fixer': 2}
        return (order.get(a, 99), a)

    out.sort(key=sort_key)
    return out


def get_all_iterations():
    """Return all iterations across all projects for inspection."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute("SELECT * FROM Iterations ORDER BY project_id, iteration_index ASC")
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()
    return rows


def get_projects_summary():
    """Return per-project summary: iterations count, total_tokens, total_time, along with project metadata."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute(
        """
        SELECT pr.project_id, pr.title, pr.topic, pr.user_info, pr.timestamp, pr.tagline, pr.user, pr.status,
               COUNT(i.id) as iterations,
               SUM(COALESCE(i.input_tokens,0) + COALESCE(i.output_tokens,0) + COALESCE(i.reasoning_tokens,0)) as total_tokens,
               SUM(COALESCE(i.time_taken,0)) as total_time
        FROM Projects pr
        LEFT JOIN Iterations i ON pr.project_id = i.project_id
        GROUP BY pr.project_id
        ORDER BY pr.timestamp DESC
        """,
        (),
    )
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()
    # ensure numeric zero instead of None
    for r in rows:
        r['iterations'] = int(r['iterations'] or 0)
        r['total_tokens'] = int(r['total_tokens'] or 0)
        r['total_time'] = float(r['total_time'] or 0.0)
    return rows


def get_token_stats_all():
    """Aggregate across all projects: per-agent mean/std for tokens and time taken."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute("SELECT step, input_tokens, output_tokens, reasoning_tokens, time_taken FROM Iterations")
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()

    groups = {}

    def infer_agent(step: str) -> str:
        if not step:
            return 'other'
        s = step.lower()
        if 'generator' in s:
            return 'generator'
        if 'critic' in s:
            return 'critic'
        if 'fixer' in s or 'fix' in s:
            return 'fixer'
        return s.split()[0]

    for r in rows:
        step = r.get('step') or ''
        agent = infer_agent(step)
        itoks = r.get('input_tokens') or 0
        otoks = r.get('output_tokens') or 0
        rtoks = r.get('reasoning_tokens') or 0
        total = (itoks or 0) + (otoks or 0) + (rtoks or 0)
        ttime = r.get('time_taken') or 0.0
        groups.setdefault(agent, {'tokens': [], 'times': []})
        groups[agent]['tokens'].append(total)
        groups[agent]['times'].append(float(ttime))

    out = []
    for agent, data in groups.items():
        toks = data['tokens']
        times = data['times']
        cnt = len(toks)
        try:
            mean_toks = float(statistics.mean(toks)) if cnt else 0.0
        except statistics.StatisticsError:
            mean_toks = 0.0
        try:
            std_toks = float(statistics.stdev(toks)) if cnt > 1 else 0.0
        except statistics.StatisticsError:
            std_toks = 0.0

        try:
            mean_time = float(statistics.mean(times)) if cnt else 0.0
        except statistics.StatisticsError:
            mean_time = 0.0
        try:
            std_time = float(statistics.stdev(times)) if cnt > 1 else 0.0
        except statistics.StatisticsError:
            std_time = 0.0

        out.append({
            'agent': agent,
            'count': cnt,
            'mean_tokens': mean_toks,
            'std_tokens': std_toks,
            'mean_time': mean_time,
            'std_time': std_time,
        })

    # sort stable
    out.sort(key=lambda it: ({'generator':0,'critic':1,'fixer':2}.get(it['agent'], 99), it['agent']))
    return out


def list_projects():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute("SELECT * FROM Projects ORDER BY timestamp DESC")
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()
    return rows


def get_project(project_id: str):
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute("SELECT * FROM Projects WHERE project_id = ?", (project_id,))
    row = cur.fetchone()
    conn.close()
    if row:
        return dict(row)
    return None


def delete_project(project_id: str) -> bool:
    """Delete a project row from the Projects table.

    Returns True if a row was deleted, False otherwise.
    This does NOT touch the Iterations table or the filesystem.
    """
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("DELETE FROM Projects WHERE project_id = ?", (project_id,))
    deleted = cur.rowcount
    conn.commit()
    conn.close()
    return deleted > 0

def save_error(project_id: str, error: str, context: str = ""):
    """Log an error to the Errors table."""
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    ts = datetime.now(timezone.utc).isoformat()
    cur.execute(
        "INSERT INTO Errors (project_id, timestamp, error, context) VALUES (?, ?, ?, ?)",
        (project_id, ts, error, context),
    )
    conn.commit()
    conn.close()


def get_errors(project_id: str = None):
    """Return errors, optionally filtered by project_id."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    if project_id:
        cur.execute("SELECT * FROM Errors WHERE project_id = ? ORDER BY timestamp DESC", (project_id,))
    else:
        cur.execute("SELECT * FROM Errors ORDER BY timestamp DESC")
    rows = [dict(r) for r in cur.fetchall()]
    conn.close()
    return rows


if __name__ == "__main__":
    init_db()
    save_project("test_project", "Pending Test Project", "Testing", "User info here", "A sample tagline", "guest", "public")
    save_project("test_project1", "Failed Test Project", "Testing", "User info here", "A sample tagline", "guest", "failure")
    save_project("test_project2", "Test Project", "Testing", "User info here", "A sample tagline", "guest", "pending")
