from fastapi import APIRouter, HTTPException, Query

from app.config import settings
from app.schemas.task_schema import (
    TaskGenerationRequest,
    TaskGenerationResponse,
    TaskListResponse,
    TaskResponse,
)
from app.services.task_service import create_task, get_public_task, list_public_tasks
from app.storage.task_store import get_task


router = APIRouter(tags=["tasks"])


@router.post(
    "/tasks/generate",
    response_model=TaskGenerationResponse,
    response_model_exclude_none=True,
    summary="Generate a visual task",
    status_code=201,
)
def generate_task(request: TaskGenerationRequest):
    try:
        return create_task(request)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get(
    "/tasks",
    response_model=TaskListResponse,
    summary="List recent public tasks",
)
def read_recent_tasks(limit: int = Query(default=8, ge=1, le=50)):
    return {"tasks": list_public_tasks(limit)}


@router.get(
    "/tasks/{task_id}",
    response_model=TaskResponse,
    response_model_exclude_none=True,
    summary="Get public task metadata",
    responses={404: {"description": "Task not found"}},
)
def read_task(task_id: str):
    task = get_public_task(task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


if settings.debug:
    @router.get("/debug/{task_id}", include_in_schema=False)
    def debug_task(task_id: str):
        task = get_task(task_id)
        if task is None:
            raise HTTPException(status_code=404, detail="Task not found")
        return {
            "ground_truth": task["ground_truth"],
            "data": task["data"],
        }
