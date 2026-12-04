from typing import Any


_tasks: dict[str, dict[str, Any]] = {}


def save_task(task_id: str, task: dict[str, Any]) -> None:
    _tasks[task_id] = task


def get_task(task_id: str) -> dict[str, Any] | None:
    return _tasks.get(task_id)