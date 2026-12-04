from uuid import uuid4

from app.config import settings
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
    try:
        save_task(task_id, task)
    except Exception:
        (settings.generated_dir / generated["filename"]).unlink(missing_ok=True)
        raise

    return {
        "task_id": task_id,
        "image_url": f"/generated/{generated['filename']}",
        "question": generated["question"],
        "category": task["category"],
    }