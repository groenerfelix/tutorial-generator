from datetime import datetime, timezone
from typing import Optional
from dataclasses import dataclass, field, asdict
import threading
import asyncio
import time
import random


@dataclass
class Step:
    name: str
    description: str = ""
    expected_duration_seconds: int = 30
    started_at: Optional[str] = None
    ended_at: Optional[str] = None

    def start(self):
        self.started_at = datetime.now(timezone.utc).isoformat()

    def complete(self, new_description: Optional[str] = None):
        self.ended_at = datetime.now(timezone.utc).isoformat()
        if new_description is not None:
            self.description = new_description

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class Project:
    project_id: str
    steps: list[Step] = field(default_factory=list)
    current_step_index: int = 0
    aborted: bool = False

    def to_dict(self) -> dict:
        return {
            "project_id": self.project_id,
            "steps": [s.to_dict() for s in self.steps],
            "current_step_index": self.current_step_index,
            "aborted": self.aborted,
        }


class TaskTracker:
    """
    Thread-safe task tracker that manages project steps and SSE subscriptions.
    Supports multiple projects running in parallel.
    """

    def __init__(self):
        self._lock = threading.RLock()
        self._projects: dict[str, Project] = {}
        # SSE subscribers: project_id -> list[asyncio.Queue]
        self._subscribers: dict[str, list[asyncio.Queue]] = {}
        # Reference to the main event loop for thread-safe queue operations
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    def set_event_loop(self, loop: asyncio.AbstractEventLoop):
        """Set the main event loop for thread-safe publishing from worker threads."""
        self._loop = loop

    # ─────────────────────────────────────────────────────────────────────────
    # Project lifecycle
    # ─────────────────────────────────────────────────────────────────────────

    def create_project(self, project_id: str) -> Project:
        """Create a new empty project."""
        with self._lock:
            project = Project(project_id=project_id)
            self._projects[project_id] = project
            self._publish(project_id, "created", "Project created")
            return project

    def get_project(self, project_id: str) -> Optional[Project]:
        with self._lock:
            return self._projects.get(project_id)

    def delete_project(self, project_id: str, aborted: bool = False):
        """Remove project from tracker and notify subscribers."""
        with self._lock:
            project = self._projects.get(project_id)
            if project:
                project.aborted = aborted
            # Send finished event before cleaning up
            event_type = "aborted" if aborted else "finished"
            self._publish(project_id, event_type, "Generation completed")
            # Remove project from tracker
            if project_id in self._projects:
                del self._projects[project_id]
            # Clean up subscriber list (queues will be closed by their owners)
            self._subscribers.pop(project_id, None)

    # ─────────────────────────────────────────────────────────────────────────
    # Step management
    # ─────────────────────────────────────────────────────────────────────────

    def add_step(
        self,
        project_id: str,
        name: str,
        description: str = "",
        expected_duration_seconds: int = 30,
    ) -> Optional[Step]:
        """Add a new step to the project."""
        with self._lock:
            project = self._projects.get(project_id)
            if not project:
                return None
            step = Step(
                name=name,
                description=description,
                expected_duration_seconds=expected_duration_seconds,
            )
            project.steps.append(step)
            self._publish(project_id, "step_added", name)
            return step

    def start_step(self, project_id: str, step_name: str):
        """Mark a step as started by name (sets started_at)."""
        with self._lock:
            project = self._projects.get(project_id)
            if not project:
                return
            for i, step in enumerate(project.steps):
                # Start if not yet started
                if step.name == step_name and step.started_at is None:
                    step.start()
                    project.current_step_index = i
                    break
            self._publish(project_id, "step_started", step_name)

    def complete_step(self, project_id: str, step_name: str, new_description: Optional[str] = None):
        """Mark a step as completed by name (sets ended_at, optionally update description)."""
        with self._lock:
            project = self._projects.get(project_id)
            if not project:
                return
            for step in project.steps:
                # Complete if started but not yet completed
                if step.name == step_name and step.started_at and step.ended_at is None:
                    step.complete(new_description)
                    break
            self._publish(project_id, "step_completed", step_name)

    # ─────────────────────────────────────────────────────────────────────────
    # SSE Subscription management
    # ─────────────────────────────────────────────────────────────────────────

    def subscribe(self, project_id: str) -> asyncio.Queue:
        """
        Subscribe to updates for a project. Returns an asyncio.Queue.
        The caller should read from the queue and send events to the client.
        """
        q: asyncio.Queue = asyncio.Queue()
        with self._lock:
            self._subscribers.setdefault(project_id, []).append(q)
        return q

    def unsubscribe(self, project_id: str, queue: asyncio.Queue):
        """Remove a subscriber queue."""
        with self._lock:
            queues = self._subscribers.get(project_id, [])
            if queue in queues:
                queues.remove(queue)

    def get_project_state(self, project_id: str) -> Optional[dict]:
        """Get the current state of a project as a dict for SSE."""
        with self._lock:
            project = self._projects.get(project_id)
            if project:
                return project.to_dict()
            return None

    def _publish(self, project_id: str, event: str, message: str):
        """Publish an update to all subscribers of a project."""
        with self._lock:
            project = self._projects.get(project_id)
            payload = {
                "event": event,
                "message": message,
                "project": project.to_dict() if project else None,
            }
            queues = self._subscribers.get(project_id, [])
            for q in list(queues):
                try:
                    if self._loop is not None and self._loop.is_running():
                        try:
                            self._loop.call_soon_threadsafe(q.put_nowait, payload)
                        except Exception:
                            try:
                                q.put_nowait(payload)
                            except Exception:
                                pass
                    else:
                        q.put_nowait(payload)
                except Exception:
                    pass

    def abort_project(self, project_id: str):
        """Abort the project and notify subscribers."""
        self.delete_project(project_id, aborted=True)

    # ─────────────────────────────────────────────────────────────────────────
    # Mock / Testing
    # ─────────────────────────────────────────────────────────────────────────

    def run_mock(self, project_id: str, duration: int = 10):
        """
        Run a mock generation process for testing:
        - Creates 3 steps
        - Completes step 1 (10s sleep)
        - Completes steps 2 and 3 in parallel (10s sleep each)
        - Adds step 4 after steps 2 and 3 are complete
        - Completes step 4 (10s sleep)
        - Deletes the project (finished)
        """
        import concurrent.futures
        variance = duration // 5 # +/- 20% variance

        # Create project and add initial steps
        self.create_project(project_id)
        self.add_step(project_id, "Step 1", "First step", duration)
        self.add_step(project_id, "Step 2", "Second step (parallel)", duration)
        self.add_step(project_id, "Step 3", "Third step (parallel)", duration)

        def run_step(step_name: str):
            self.start_step(project_id, step_name)
            time.sleep(duration + random.randint(-variance, variance))
            self.complete_step(project_id, step_name)

        # Step 1: sequential
        run_step("Step 1")

        # Steps 2 and 3: parallel
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
            futures = [
                executor.submit(run_step, "Step 2"),
                executor.submit(run_step, "Step 3"),
            ]
            concurrent.futures.wait(futures)

        # Add step 4 after parallel steps complete
        self.add_step(project_id, "Step 4", "Fourth step (added later)", duration)

        # Step 4: sequential
        run_step("Step 4")

        # Finished
        self.delete_project(project_id)


# Global singleton instance
tracker = TaskTracker()