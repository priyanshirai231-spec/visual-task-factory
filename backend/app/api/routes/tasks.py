from fastapi import APIRouter, HTTPException

from app.schemas.task_schema import TaskGenerationRequest, TaskResponse
from app.services.task_service import create_task
from app.storage.task_store import get_task


router = APIRouter(tags=["tasks"])


@router.post(
    "/tasks/generate",
    response_model=TaskResponse,
    summary="Generate a visual task",
    status_code=201,
)
@router.post(
    "/generate",
    response_model=TaskResponse,
    summary="Generate a visual task (legacy route)",
    status_code=200,
    include_in_schema=False,
)
def generate_task(_request: TaskGenerationRequest | None = None):
    """Generate a chart task and return its public metadata."""
    return create_task()


@router.get(
    "/debug/{task_id}",
    summary="Get task ground truth",
    responses={404: {"description": "Task not found"}},
)
def debug_task(task_id: str):
    """Return ground truth for a task held by this backend process."""
    task = get_task(task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return task["ground_truth"]