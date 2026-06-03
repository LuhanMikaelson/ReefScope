import asyncio
import logging
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)


class TaskStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


@dataclass
class Task:
    id: str
    status: TaskStatus
    progress: float = 0.0
    result: Optional[Any] = None
    error: Optional[str] = None
    created_at: datetime = field(default_factory=datetime.utcnow)
    completed_at: Optional[datetime] = None


class TaskManager:
    """In-memory task store for background inference jobs."""

    def __init__(self, max_tasks: int = 100):
        self._tasks: Dict[str, Task] = {}
        self._max_tasks = max_tasks
        self._lock = asyncio.Lock()

    async def create_task(self) -> str:
        task_id = str(uuid.uuid4())
        async with self._lock:
            if len(self._tasks) >= self._max_tasks:
                self._evict_old_tasks()
            self._tasks[task_id] = Task(
                id=task_id, status=TaskStatus.PENDING
            )
        return task_id

    async def update_progress(self, task_id: str, progress: float) -> None:
        async with self._lock:
            if task_id in self._tasks:
                self._tasks[task_id].progress = progress
                self._tasks[task_id].status = TaskStatus.RUNNING

    async def complete_task(self, task_id: str, result: Any) -> None:
        async with self._lock:
            if task_id in self._tasks:
                task = self._tasks[task_id]
                task.status = TaskStatus.COMPLETED
                task.progress = 1.0
                task.result = result
                task.completed_at = datetime.utcnow()

    async def fail_task(self, task_id: str, error: str) -> None:
        async with self._lock:
            if task_id in self._tasks:
                task = self._tasks[task_id]
                task.status = TaskStatus.FAILED
                task.error = error
                task.completed_at = datetime.utcnow()

    async def get_task(self, task_id: str) -> Optional[Task]:
        return self._tasks.get(task_id)

    def _evict_old_tasks(self):
        completed = [
            (tid, t)
            for tid, t in self._tasks.items()
            if t.status in (TaskStatus.COMPLETED, TaskStatus.FAILED)
        ]
        completed.sort(key=lambda x: x[1].created_at)
        for tid, _ in completed[: len(completed) // 2]:
            del self._tasks[tid]
