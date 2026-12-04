from uuid import uuid4

from app.generators.chart_generator import generate_chart
from app.storage.task_store import save_task


def create_task() -> dict[str, str]:
    generated = generate_chart()
    task_id = str(uuid4())
    task = {
        **generated,
        "task_id": task_id,
        "category": "chart",
    }
    save_task(task_id, task)
    return {
        "task_id": task_id,
        "image_url": f"/generated/{generated['filename']}",
        "question": generated["question"],
        "category": task["category"],
    }