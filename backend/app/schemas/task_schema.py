from typing import Literal

from pydantic import BaseModel, Field


class TaskGenerationRequest(BaseModel):
    chart_type: str | None = None
    reasoning_type: str | None = None
    category: str | None = None
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    seed: int | None = Field(default=None, ge=0, le=4_294_967_295)
    with_twin: bool = False


class TaskResponse(BaseModel):
    task_id: str
    image_url: str
    question: str
    category: str
    reasoning_type: str
    chart_type: str
    difficulty: str
    seed: int
    pair_id: str | None = None
    variant: str | None = None
    change_note: str | None = None


class TaskGenerationResponse(TaskResponse):
    twin: TaskResponse | None = None


class PublicTaskResponse(TaskResponse):
    pass


class TaskSummaryResponse(BaseModel):
    task_id: str
    image_url: str
    question: str
    category: str
    reasoning_type: str
    chart_type: str
    difficulty: str
    pair_id: str | None = None
    created_at: str


class TaskListResponse(BaseModel):
    tasks: list[TaskSummaryResponse]


class EvaluateRequest(BaseModel):
    task_id: str
    model: str = "manual"
    blind: bool = False
    response: str | None = Field(default=None, max_length=4000)


class BenchmarkRequest(BaseModel):
    count: int = Field(default=12, ge=1, le=50)
    models: list[str] = Field(min_length=1, max_length=8)
    blind: bool = True
    reasoning_types: list[str] | None = Field(default=None, min_length=1, max_length=6)
    difficulties: list[Literal["easy", "medium", "hard"]] = Field(
        default_factory=lambda: ["easy", "medium", "hard"], min_length=1, max_length=3
    )