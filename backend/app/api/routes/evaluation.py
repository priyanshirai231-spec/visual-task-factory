from __future__ import annotations

import asyncio
from collections import defaultdict
from uuid import uuid4

from fastapi import APIRouter, HTTPException

from app.config import settings
from app.evaluators.answer_checker import check_answer
from app.generators.chart_generator import (
    CHARTS_BY_REASONING,
    CHART_TYPES,
    DIFFICULTIES,
    REASONING_TYPES,
    build_task_data,
)
from app.schemas.task_schema import BenchmarkRequest, EvaluateRequest
from app.services.model_runner import ModelProviderError, run_model
from app.storage.task_store import (
    count_tasks,
    get_task,
    list_evaluations,
    list_tasks,
    save_evaluation,
)


router = APIRouter(tags=["evaluation"])


def _score(
    task: dict,
    model: str,
    response: str,
    blind: bool,
    latency_ms=None,
    token_usage=None,
    benchmark_id: str | None = None,
) -> dict:
    scored = check_answer(response, task["ground_truth"])
    record = save_evaluation(
        task=task,
        model=model,
        response=response,
        is_correct=scored["correct"],
        status="scored",
        error_category=scored["error_category"],
        latency_ms=latency_ms,
        token_usage=token_usage,
        blind=blind,
        benchmark_id=benchmark_id,
    )
    return {
        "evaluation_id": record["id"],
        "task_id": task["task_id"],
        "model": model,
        "correct": scored["correct"],
        "model_answer": response,
        "correct_answer": task["ground_truth"]["answer"],
        "normalized_answer": scored["normalized_answer"],
        "normalized_error": scored["normalized_error"],
        "error_category": scored["error_category"],
        "latency_ms": latency_ms,
        "token_usage": token_usage,
        "blind": blind,
        "scored_by": "backend",
    }


@router.get("/capabilities", summary="Get supported evaluation capabilities")
def capabilities():
    return {
        "categories": list(REASONING_TYPES),
        "reasoning_types": list(REASONING_TYPES),
        "chart_types": list(CHART_TYPES),
        "difficulties": list(DIFFICULTIES),
        "twins": True,
        "blind": True,
        "models": [{"id": name, "name": name} for name in settings.models],
        "source": "backend",
    }


@router.post("/evaluate/submit", summary="Score a candidate answer")
def submit_answer(request: EvaluateRequest):
    if not request.response:
        raise HTTPException(status_code=422, detail="A candidate response is required")
    task = get_task(request.task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return _score(task, request.model or "manual", request.response, request.blind)


@router.post("/evals/run", summary="Run or score one task")
async def run_evaluation(request: EvaluateRequest):
    task = get_task(request.task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    if request.response is not None:
        return _score(task, request.model or "manual", request.response, request.blind)
    image_path = None if request.blind else settings.generated_dir / task["filename"]
    if image_path is not None and not image_path.is_file():
        raise HTTPException(status_code=410, detail="Task image is no longer available")
    try:
        result = await run_model(request.model, task["question"], image_path)
    except ModelProviderError as exc:
        save_evaluation(
            task=task,
            model=request.model,
            response=None,
            is_correct=None,
            status="failed",
            error_category="provider_error",
            blind=request.blind,
        )
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return _score(
        task,
        request.model,
        result.response,
        request.blind,
        latency_ms=result.latency_ms,
        token_usage=result.token_usage,
    )


@router.post("/evaluate/benchmark", summary="Run a bounded model benchmark")
async def run_benchmark(request: BenchmarkRequest):
    unknown_models = sorted(set(request.models) - set(settings.models))
    if unknown_models:
        raise HTTPException(status_code=422, detail=f"Unconfigured models: {', '.join(unknown_models)}")
    reasoning_types = request.reasoning_types or list(REASONING_TYPES)
    unknown_types = sorted(set(reasoning_types) - set(REASONING_TYPES))
    if unknown_types:
        raise HTTPException(status_code=422, detail=f"Unsupported reasoning types: {', '.join(unknown_types)}")

    benchmark_id = str(uuid4())
    tasks = []
    for index in range(request.count):
        reasoning_type = reasoning_types[index % len(reasoning_types)]
        difficulty = request.difficulties[index % len(request.difficulties)]
        supported = CHARTS_BY_REASONING[reasoning_type]
        chart_type = supported[index % len(supported)]
        from app.schemas.task_schema import TaskGenerationRequest
        from app.services.task_service import create_task

        pair_public = create_task(TaskGenerationRequest(
            chart_type=chart_type,
            reasoning_type=reasoning_type,
            difficulty=difficulty,
            with_twin=True,
        ))
        tasks.extend(
            get_task(task_id)
            for task_id in (pair_public["task_id"], pair_public["twin"]["task_id"])
        )

    async def execute(task: dict, model: str, blind: bool) -> dict:
        try:
            result = await run_model(
                model,
                task["question"],
                None if blind else settings.generated_dir / task["filename"],
            )
            return _score(
                task,
                model,
                result.response,
                blind,
                latency_ms=result.latency_ms,
                token_usage=result.token_usage,
                benchmark_id=benchmark_id,
            )
        except ModelProviderError as exc:
            save_evaluation(
                task=task,
                model=model,
                response=None,
                is_correct=None,
                status="failed",
                error_category="provider_error",
                blind=blind,
                benchmark_id=benchmark_id,
            )
            return {
                "task_id": task["task_id"],
                "model": model,
                "blind": blind,
                "status": "failed",
                "error": str(exc),
            }

    modes = (False, True) if request.blind else (False,)
    results = await asyncio.gather(
        *(execute(task, model, blind) for task in tasks for model in request.models for blind in modes)
    )
    return {
        "benchmark_id": benchmark_id,
        "requested": len(results),
        "completed": sum(result.get("status") != "failed" for result in results),
        "failed": sum(result.get("status") == "failed" for result in results),
        "results": results,
    }


def _rate(rows: list[dict]) -> float | None:
    scored = [row for row in rows if row["correct"] is not None]
    return sum(row["correct"] for row in scored) / len(scored) if scored else None


def _group_rates(rows: list[dict], field: str) -> dict:
    groups: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        if row["correct"] is not None:
            groups[row[field]].append(row)
    return {key: _rate(group) for key, group in groups.items()}


def _metrics() -> dict:
    rows = list_evaluations()
    scored = [row for row in rows if row["correct"] is not None]
    models = sorted({row["model"] for row in rows})
    model_rows = []
    for model in models:
        mine = [row for row in rows if row["model"] == model]
        normal = [row for row in mine if not row["blind"]]
        blind_rows = [row for row in mine if row["blind"] and row["correct"] is not None]
        pair_groups: dict[str, list[dict]] = defaultdict(list)
        for row in normal:
            if row["pair_id"]:
                pair_groups[row["pair_id"]].append(row)
        pairs = [items for items in pair_groups.values() if len(items) >= 2]
        non_abstain = [row for row in normal if row["category"] != "abstain"]
        normal_scored = [row for row in normal if row["correct"] is not None]
        errors: dict[str, int] = defaultdict(int)
        for row in normal_scored:
            if not row["correct"]:
                errors[row["error_category"] or "misread"] += 1
        accuracy = _rate(normal)
        blind_accuracy = _rate(blind_rows)
        non_abstain_accuracy = _rate(non_abstain)
        model_rows.append({
            "model": model,
            "n": len(normal_scored),
            "blind_n": len(blind_rows),
            "pairs": len(pairs),
            "accuracy": accuracy,
            "pair_accuracy": (
                sum(all(row["correct"] for row in pair) for pair in pairs) / len(pairs)
                if pairs else None
            ),
            "one_sided_rate": (
                sum(len({row["correct"] for row in pair}) > 1 for pair in pairs) / len(pairs)
                if pairs else None
            ),
            "blind_accuracy": blind_accuracy,
            "blind_gap": non_abstain_accuracy - blind_accuracy
            if non_abstain_accuracy is not None and blind_accuracy is not None else None,
            "abstention_accuracy": _rate([row for row in normal if row["category"] == "abstain"]),
            "by_difficulty": _group_rates(normal, "difficulty"),
            "by_category": _group_rates(normal, "category"),
            "errors": dict(errors),
        })
    return {
        "models": model_rows,
        "totals": {
            "runs": len(scored),
            "pairs": len({row["pair_id"] for row in scored if row["pair_id"]}),
            "benchmarks": len({row["benchmark_id"] for row in rows if row["benchmark_id"]}),
        },
        "tasks": count_tasks(),
        "failed_calls": sum(row["status"] == "failed" for row in rows),
    }


@router.get("/metrics", summary="Get model metrics")
def metrics():
    return _metrics()


@router.get("/evaluations", summary="List scored evaluation history")
def evaluations():
    return {
        "evals": [
            {
                "id": row["id"],
                "task_id": row["task_id"],
                "model": row["model"],
                "category": row["category"],
                "difficulty": row["difficulty"],
                "correct": row["correct"],
                "model_answer": row["response"],
                "response_time_ms": row["latency_ms"],
                "created_at": row["created_at"],
                "benchmark_id": row["benchmark_id"],
            }
            for row in list_evaluations()
            if row["correct"] is not None
        ],
        "source": "backend",
    }


@router.get("/reports/diagnostics", summary="Get diagnostic report")
def diagnostics():
    rows = list_evaluations()
    return {
        **_metrics(),
        "by_chart_type": _group_rates(rows, "chart_type"),
        "by_reasoning_type": _group_rates(rows, "reasoning_type"),
        "by_difficulty": _group_rates(rows, "difficulty"),
        "failure_modes": {
            row["error_category"]: sum(
                1 for item in rows
                if item["error_category"] == row["error_category"] and item["status"] == "scored"
            )
            for row in rows
            if row["error_category"]
        },
    }


@router.get("/validation", summary="Check reproducible task answer keys")
def validation():
    tasks = list_tasks()
    checked = 0
    matching = 0
    for task in tasks:
        try:
            regenerated = build_task_data(
                task["chart_type"],
                task["reasoning_type"],
                task["difficulty"],
                task["seed"],
            )
            checked += 1
            expected_data = {
                "labels": regenerated["labels"],
                "series": regenerated["series"],
                "threshold": regenerated["threshold"],
            }
            expected_truth = {
                "answer": regenerated["answer"],
                "answer_type": regenerated["answer_type"],
                "tolerance": regenerated["tolerance"],
                "unit": regenerated.get("unit"),
                "aliases": regenerated.get("aliases", []),
            }
            if (
                expected_data == task["data"]
                and regenerated["question"] == task["question"]
                and expected_truth == task["ground_truth"]
            ):
                matching += 1
        except (KeyError, ValueError):
            continue
    return {
        "source": "backend",
        "tasks_checked": checked,
        "agreement_rate": matching / checked if checked else None,
        "quarantined": checked - matching,
        "injected_errors": 0,
        "caught": 0,
        "method": "Deterministic answer regeneration from the stored seed (not an independent pixel audit)",
    }
