from pydantic import BaseModel


class TaskGenerationRequest(BaseModel):
    category: str | None = None
    difficulty: str | None = None


class TaskResponse(BaseModel):
    task_id: str
    image_url: str
    question: str
    category: str