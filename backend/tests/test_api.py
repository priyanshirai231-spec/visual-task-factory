import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.storage import task_store


@pytest.fixture
def api_client(tmp_path, monkeypatch):
    monkeypatch.setattr(task_store, "DATABASE_PATH", tmp_path / "tasks.sqlite3")
    return TestClient(app, raise_server_exceptions=False)


def test_status_documentation_and_cors(api_client):
    assert api_client.get("/").json()["status"] == "ok"
    assert api_client.get("/health").json() == {"status": "healthy"}
    openapi = api_client.get("/openapi.json")
    assert openapi.status_code == 200
    assert "/tasks/generate" in openapi.json()["paths"]
    assert "/generate" not in openapi.json()["paths"]
    assert api_client.get("/docs").status_code == 200

    preflight = api_client.options(
        "/tasks/generate",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_generate_serve_image_and_read_ground_truth(api_client):
    response = api_client.post(
        "/tasks/generate",
        json={"category": "chart", "difficulty": "medium"},
    )
    assert response.status_code == 201
    task = response.json()
    assert task["task_id"]
    assert task["category"] == "chart"
    assert task["image_url"].startswith("/generated/")

    image_path = settings.generated_dir / task["image_url"].rsplit("/", 1)[-1]
    try:
        image = api_client.get(task["image_url"])
        assert image.status_code == 200
        assert image.headers["content-type"] == "image/png"
        assert image.content.startswith(b"\x89PNG\r\n\x1a\n")

        ground_truth = api_client.get(f"/debug/{task['task_id']}")
        assert ground_truth.status_code == 200
        assert "tallest_category" in ground_truth.json()
    finally:
        image_path.unlink(missing_ok=True)


def test_legacy_generate_alias_and_missing_task_error(api_client):
    response = api_client.post("/generate")
    assert response.status_code == 200
    image_name = response.json()["image_url"].rsplit("/", 1)[-1]
    (settings.generated_dir / image_name).unlink(missing_ok=True)

    missing = api_client.get("/debug/not-a-task")
    assert missing.status_code == 404
    assert missing.json() == {
        "error": {
            "code": "not_found",
            "message": "Task not found",
            "details": None,
        }
    }


def test_validation_errors_use_the_api_error_shape(api_client):
    response = api_client.post("/tasks/generate", json={"category": 123})
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["message"] == "Request validation failed"
    assert error["details"]


def test_task_store_reads_saved_record_from_a_new_connection(tmp_path, monkeypatch):
    database_path = tmp_path / "persistent-tasks.sqlite3"
    monkeypatch.setattr(task_store, "DATABASE_PATH", database_path)
    task = {
        "filename": "chart_test.png",
        "question": "Which category has the tallest bar?",
        "category": "chart",
        "ground_truth": {"tallest_category": "B"},
    }

    task_store.save_task("task-123", task)

    assert task_store.get_task("task-123") == {
        "task_id": "task-123",
        **task,
    }
    assert database_path.is_file()


def test_unexpected_errors_use_the_api_error_shape(monkeypatch, api_client):
    def fail_generation():
        raise RuntimeError("internal detail")

    monkeypatch.setattr("app.services.task_service.generate_chart", fail_generation)
    response = api_client.post("/tasks/generate")
    assert response.status_code == 500
    assert response.json() == {
        "error": {
            "code": "internal_server_error",
            "message": "Internal server error",
            "details": None,
        }
    }
