from uuid import uuid4

from app.config import settings
from app.generators.chart_generator import CHARTS_BY_REASONING, generate_chart
from app.schemas.task_schema import TaskGenerationRequest
from app.storage.task_store import get_task, list_tasks, save_tasks


_LEGACY_CATEGORIES = {
    "chart": "extremum_localization",
    "value": "threshold_filtering",
    "comparison": "cross_category_delta",
    "legend": "multi_hop_intersection",
}
_DEFAULT_CHART = {
    "extremum_localization": "bar",
    "cross_category_delta": "bar",
    "trend_slope": "line",
    "proportional_aggregation": "pie",
    "threshold_filtering": "bar",
    "multi_hop_intersection": "grouped_bar",
}


def create_task(request: TaskGenerationRequest) -> dict:
    reasoning_type = request.reasoning_type or _LEGACY_CATEGORIES.get(
        request.category or "", request.category
    ) or "extremum_localization"
    chart_type = request.chart_type or _DEFAULT_CHART.get(reasoning_type)
    if chart_type is None or reasoning_type not in CHARTS_BY_REASONING:
        raise ValueError("Unsupported reasoning type")

    pair_id = str(uuid4()) if request.with_twin else None
    generated_tasks = []
    try:
        generated_tasks.append(
            generate_chart(
                chart_type=chart_type,
                reasoning_type=reasoning_type,
                difficulty=request.difficulty,
                seed=request.seed,
            )
        )
        if request.with_twin:
            generated_tasks.append(
                generate_chart(
                    chart_type=chart_type,
                    reasoning_type=reasoning_type,
                    difficulty=request.difficulty,
                    seed=generated_tasks[0]["seed"],
                    variant="twin",
                )
            )
        tasks = [
            {
                **generated,
                "task_id": str(uuid4()),
                "category": reasoning_type,
                "pair_id": pair_id,
            }
            for generated in generated_tasks
        ]
        save_tasks([(task["task_id"], task) for task in tasks])
    except Exception:
        for generated in generated_tasks:
            (settings.generated_dir / generated["filename"]).unlink(missing_ok=True)
        raise

    response = public_task(tasks[0])
    if len(tasks) == 2:
        response["twin"] = public_task(tasks[1])
    return response


def public_task(task: dict) -> dict:
    response = {
        "task_id": task["task_id"],
        "image_url": f"/generated/{task['filename']}",
        "question": task["question"],
        "category": task["reasoning_type"],
        "reasoning_type": task["reasoning_type"],
        "chart_type": task["chart_type"],
        "difficulty": task["difficulty"],
        "seed": task["seed"],
        "pair_id": task.get("pair_id"),
    }
    if task.get("change_note"):
        response["variant"] = task["variant"]
        response["change_note"] = task["change_note"]
    return response


def get_public_task(task_id: str) -> dict | None:
    task = get_task(task_id)
    return public_task(task) if task else None


def list_public_tasks(limit: int = 8) -> list[dict]:
    return [
        {
            **public_task(task),
            "created_at": task["created_at"],
        }
        for task in list_tasks(limit)
    ]
