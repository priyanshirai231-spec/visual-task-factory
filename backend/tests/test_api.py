import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.storage import task_store


@pytest.fixture
def api_client(tmp_path, monkeypatch):
    monkeypatch.setattr(task_store, "DATABASE_PATH", tmp_path / "tasks.sqlite3")
    return TestClient(app, raise_server_exceptions=False)


def test_status_openapi_and_cors(api_client):
    assert api_client.get("/").json()["status"] == "ok"
    assert api_client.get("/health").json() == {"status": "healthy"}
    openapi = api_client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    assert "/api/v1/tasks/generate" in paths
    assert "/api/v1/tasks" in paths
    assert "/api/v1/tasks/{task_id}" in paths
    assert "/api/v1/reports/diagnostics" in paths
    assert "/api/v1/debug/{task_id}" not in paths
    assert api_client.get("/docs").status_code == 200

    preflight = api_client.options(
        "/api/v1/tasks/generate",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_generate_public_task_and_image_never_expose_private_data(api_client):
    response = api_client.post(
        "/api/v1/tasks/generate",
        json={
            "chart_type": "grouped_bar",
            "reasoning_type": "cross_category_delta",
            "difficulty": "medium",
            "seed": 123,
        },
    )
    assert response.status_code == 201
    task = response.json()
    assert task["task_id"]
    assert task["reasoning_type"] == "cross_category_delta"
    assert task["chart_type"] == "grouped_bar"
    assert task["seed"] == 123
    assert task["image_url"].startswith("/generated/")
    assert "answer" not in task
    assert "data" not in task
    assert "ground_truth" not in task

    public = api_client.get(f"/api/v1/tasks/{task['task_id']}")
    assert public.status_code == 200
    assert public.json() == task
    assert "answer" not in public.text

    image = api_client.get(task["image_url"])
    assert image.status_code == 200
    assert image.headers["content-type"] == "image/png"
    assert image.content.startswith(b"\x89PNG\r\n\x1a\n")

    assert api_client.get(f"/debug/{task['task_id']}").status_code == 404
    assert api_client.get(f"/api/v1/debug/{task['task_id']}").status_code == 404
    (settings.generated_dir / task["image_url"].rsplit("/", 1)[-1]).unlink(missing_ok=True)


def test_recent_task_list_returns_public_data_only_and_honors_limit(api_client):
    generated = [
        api_client.post(
            "/api/v1/tasks/generate",
            json={"reasoning_type": "threshold_filtering", "seed": seed},
        ).json()
        for seed in (201, 202)
    ]

    response = api_client.get("/api/v1/tasks?limit=1")

    assert response.status_code == 200
    tasks = response.json()["tasks"]
    assert len(tasks) == 1
    assert tasks[0]["task_id"] in {task["task_id"] for task in generated}
    assert tasks[0]["image_url"].startswith("/generated/")
    assert "created_at" in tasks[0]
    assert not {"answer", "data", "ground_truth", "seed"} & tasks[0].keys()
    assert api_client.get("/api/v1/tasks?limit=51").status_code == 422
    for task in generated:
        (settings.generated_dir / task["image_url"].rsplit("/", 1)[-1]).unlink(missing_ok=True)


def test_twin_generation_returns_paired_public_tasks_with_same_private_data(api_client):
    response = api_client.post(
        "/api/v1/tasks/generate",
        json={
            "chart_type": "grouped_bar",
            "reasoning_type": "cross_category_delta",
            "difficulty": "medium",
            "seed": 77,
            "with_twin": True,
        },
    )
    assert response.status_code == 201
    pair = response.json()
    twin = pair["twin"]
    original_private = task_store.get_task(pair["task_id"])
    twin_private = task_store.get_task(twin["task_id"])

    assert pair["pair_id"] == twin["pair_id"]
    assert pair["task_id"] != twin["task_id"]
    assert pair["image_url"] != twin["image_url"]
    assert twin["variant"] == "twin"
    assert "alternate series palette" in twin["change_note"]
    assert original_private["data"] == twin_private["data"]
    assert original_private["question"] == twin_private["question"]
    assert original_private["ground_truth"] == twin_private["ground_truth"]
    assert "answer" not in pair
    assert "data" not in twin

    for generated in (pair, twin):
        stored = task_store.get_task(generated["task_id"])
        (settings.generated_dir / stored["filename"]).unlink(missing_ok=True)


def test_manual_evaluation_scores_and_persists_without_public_task_leak(api_client):
    generated = api_client.post(
        "/api/v1/tasks/generate",
        json={"reasoning_type": "threshold_filtering", "seed": 44},
    ).json()
    private = task_store.get_task(generated["task_id"])
    answer = str(private["ground_truth"]["answer"])

    result = api_client.post(
        "/api/v1/evaluate/submit",
        json={"task_id": generated["task_id"], "response": answer},
    )
    assert result.status_code == 200
    assert result.json()["correct"] is True
    assert result.json()["correct_answer"] == private["ground_truth"]["answer"]
    assert api_client.get("/api/v1/evaluations").json()["evals"][0]["correct"] is True
    metrics = api_client.get("/api/v1/metrics").json()
    assert metrics["totals"]["runs"] == 1
    assert metrics["tasks"] == 1
    (settings.generated_dir / generated["image_url"].rsplit("/", 1)[-1]).unlink(missing_ok=True)


def test_invalid_chart_taxonomy_and_missing_task_have_api_errors(api_client):
    invalid = api_client.post(
        "/api/v1/tasks/generate",
        json={"chart_type": "pie", "reasoning_type": "trend_slope"},
    )
    assert invalid.status_code == 422
    assert invalid.json()["error"]["code"] == "http_error"

    missing = api_client.get("/api/v1/tasks/not-a-task")
    assert missing.status_code == 404
    assert missing.json()["error"] == {
        "code": "not_found",
        "message": "Task not found",
        "details": None,
    }


def test_generation_request_validation_shape(api_client):
    response = api_client.post(
        "/api/v1/tasks/generate",
        json={"reasoning_type": 123, "difficulty": "impossible"},
    )
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["message"] == "Request validation failed"
    assert error["details"]


def test_task_store_survives_new_connection(tmp_path, monkeypatch):
    database_path = tmp_path / "persistent-tasks.sqlite3"
    monkeypatch.setattr(task_store, "DATABASE_PATH", database_path)
    task = {
        "filename": "chart_test.png",
        "question": "Which category has the highest value?",
        "category": "extremum_localization",
        "reasoning_type": "extremum_localization",
        "chart_type": "bar",
        "difficulty": "easy",
        "seed": 8,
        "data": {"labels": ["A"], "series": [{"name": "Series A", "values": [4]}]},
        "ground_truth": {"answer": "A", "answer_type": "category"},
    }

    task_store.save_task("task-123", task)

    assert task_store.get_task("task-123") == {
        "task_id": "task-123",
        "pair_id": None,
        "created_at": task_store.get_task("task-123")["created_at"],
        **task,
    }
    assert database_path.is_file()


def test_task_store_migrates_existing_evaluations_table(tmp_path, monkeypatch):
    database_path = tmp_path / "legacy.sqlite3"
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            """
            CREATE TABLE tasks (
                task_id TEXT PRIMARY KEY, filename TEXT NOT NULL, question TEXT NOT NULL,
                category TEXT NOT NULL, ground_truth_json TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE evaluations (
                evaluation_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, model TEXT NOT NULL,
                response TEXT, is_correct INTEGER, status TEXT NOT NULL, error_category TEXT,
                latency_ms REAL, token_usage INTEGER, blind INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
    monkeypatch.setattr(task_store, "DATABASE_PATH", database_path)

    assert task_store.list_evaluations() == []
    with sqlite3.connect(database_path) as connection:
        task_columns = {row[1] for row in connection.execute("PRAGMA table_info(tasks)")}
        evaluation_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(evaluations)")
        }
    assert {"data_json", "pair_id", "seed"} <= task_columns
    assert "benchmark_id" in evaluation_columns


def test_model_call_requires_configured_provider(api_client):
    generated = api_client.post("/api/v1/tasks/generate", json={"seed": 9}).json()
    response = api_client.post(
        "/api/v1/evals/run",
        json={"task_id": generated["task_id"], "model": "unconfigured-model"},
    )
    assert response.status_code == 502
    assert api_client.get("/api/v1/metrics").json()["failed_calls"] == 1
    (settings.generated_dir / generated["image_url"].rsplit("/", 1)[-1]).unlink(missing_ok=True)


def test_benchmark_persists_visible_and_blind_runs(api_client, monkeypatch):
    from types import SimpleNamespace
    import app.api.routes.evaluation as evaluation
    from app.services.model_runner import ModelResult

    async def fake_run_model(_model, _question, _image_path):
        return ModelResult(response="2", latency_ms=3.0, token_usage=7)

    monkeypatch.setattr(
        evaluation,
        "settings",
        SimpleNamespace(models=("test-vlm",), generated_dir=settings.generated_dir),
    )
    monkeypatch.setattr(evaluation, "run_model", fake_run_model)
    result = api_client.post(
        "/api/v1/evaluate/benchmark",
        json={
            "count": 1,
            "models": ["test-vlm"],
            "reasoning_types": ["threshold_filtering"],
            "difficulties": ["easy"],
            "blind": True,
        },
    )
    assert result.status_code == 200
    body = result.json()
    assert body["requested"] == 4
    assert body["completed"] == 4
    assert body["failed"] == 0
    assert body["benchmark_id"]
    assert {run["blind"] for run in body["results"]} == {True, False}
    assert api_client.get("/api/v1/metrics").json()["totals"]["runs"] == 4
    history = api_client.get("/api/v1/evaluations").json()["evals"]
    assert {run["benchmark_id"] for run in history} == {body["benchmark_id"]}
    for run in body["results"]:
        task = task_store.get_task(run["task_id"])
        (settings.generated_dir / task["filename"]).unlink(missing_ok=True)
    assert {row["benchmark_id"] for row in task_store.list_evaluations()} == {body["benchmark_id"]}


def test_validation_detects_stored_data_drift(api_client):
    task = api_client.post(
        "/api/v1/tasks/generate",
        json={"reasoning_type": "threshold_filtering", "seed": 101},
    ).json()
    task_id = task["task_id"]
    with task_store._connection() as connection:
        connection.execute(
            "UPDATE tasks SET data_json = ? WHERE task_id = ?",
            ('{"labels":[],"series":[],"threshold":0}', task_id),
        )

    report = api_client.get("/api/v1/validation").json()
    assert report["tasks_checked"] == 1
    assert report["quarantined"] == 1
    assert report["agreement_rate"] == 0
    stored = task_store.get_task(task_id)
    (settings.generated_dir / stored["filename"]).unlink(missing_ok=True)
