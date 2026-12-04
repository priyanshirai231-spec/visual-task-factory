from fastapi.testclient import TestClient

from app.config import settings
from app.main import app


client = TestClient(app)


def test_status_documentation_and_cors():
    assert client.get("/").json()["status"] == "ok"
    assert client.get("/health").json() == {"status": "healthy"}
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    assert "/tasks/generate" in openapi.json()["paths"]
    assert "/generate" not in openapi.json()["paths"]
    assert client.get("/docs").status_code == 200

    preflight = client.options(
        "/tasks/generate",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_generate_serve_image_and_read_ground_truth():
    response = client.post(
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
        image = client.get(task["image_url"])
        assert image.status_code == 200
        assert image.headers["content-type"] == "image/png"
        assert image.content.startswith(b"\x89PNG\r\n\x1a\n")

        ground_truth = client.get(f"/debug/{task['task_id']}")
        assert ground_truth.status_code == 200
        assert "tallest_category" in ground_truth.json()
    finally:
        image_path.unlink(missing_ok=True)


def test_legacy_generate_alias_and_missing_task_error():
    response = client.post("/generate")
    assert response.status_code == 200
    image_name = response.json()["image_url"].rsplit("/", 1)[-1]
    (settings.generated_dir / image_name).unlink(missing_ok=True)

    missing = client.get("/debug/not-a-task")
    assert missing.status_code == 404
    assert missing.json() == {
        "error": {
            "code": "not_found",
            "message": "Task not found",
            "details": None,
        }
    }


def test_validation_errors_use_the_api_error_shape():
    response = client.post("/tasks/generate", json={"category": 123})
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["message"] == "Request validation failed"
    assert error["details"]


def test_unexpected_errors_use_the_api_error_shape(monkeypatch):
    def fail_generation():
        raise RuntimeError("internal detail")

    monkeypatch.setattr("app.services.task_service.generate_chart", fail_generation)
    test_client = TestClient(app, raise_server_exceptions=False)
    response = test_client.post("/tasks/generate")
    assert response.status_code == 500
    assert response.json() == {
        "error": {
            "code": "internal_server_error",
            "message": "Internal server error",
            "details": None,
        }
    }
