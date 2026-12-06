import hashlib
import json
from zipfile import ZipFile

from app.generators.chart_generator import CHARTS_BY_REASONING, DIFFICULTIES
from app.services.sample_package import create_sample_task_package


def test_sample_package_covers_supported_combinations_and_separates_answers(tmp_path):
    package_path = create_sample_task_package(tmp_path / "sample_tasks.zip", base_seed=100)

    with ZipFile(package_path) as archive:
        manifest = json.loads(archive.read("manifest.json"))
        tasks = json.loads(archive.read("tasks.json"))
        answer_key = json.loads(archive.read("answer_key.json"))

        expected = {
            (reasoning_type, chart_type, difficulty)
            for reasoning_type, chart_types in CHARTS_BY_REASONING.items()
            for chart_type in chart_types
            for difficulty in DIFFICULTIES
        }
        actual = {
            (task["reasoning_type"], task["chart_type"], task["difficulty"])
            for task in tasks
        }
        assert manifest["mock_data"] is False
        assert manifest["task_count"] == len(expected)
        assert actual == expected
        assert {task["task_id"] for task in tasks} == {item["task_id"] for item in answer_key}

        for task in tasks:
            assert "seed" not in task
            assert "answer" not in task
            image = archive.read(task["image"])
            assert image.startswith(b"\x89PNG\r\n\x1a\n")
            assert hashlib.sha256(image).hexdigest() == task["image_sha256"]

        assert all(item.get("answer") is not None and item.get("seed") is not None for item in answer_key)


def test_sample_package_rejects_seed_ranges_that_overflow(tmp_path):
    try:
        create_sample_task_package(tmp_path / "sample_tasks.zip", base_seed=4_294_967_295)
    except ValueError as exc:
        assert "unsigned 32-bit range" in str(exc)
    else:
        raise AssertionError("Expected an invalid seed range to be rejected")
