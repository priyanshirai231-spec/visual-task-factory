import hashlib
import json
from pathlib import Path
import subprocess
import sys


BACKEND_DIR = Path(__file__).resolve().parents[1]
CLI_PATH = BACKEND_DIR / "scripts" / "generate_task.py"


def test_task_cli_writes_model_input_separately_from_private_answer_key(tmp_path):
    result = subprocess.run(
        [
            sys.executable,
            str(CLI_PATH),
            "--reasoning-type",
            "cross_category_delta",
            "--chart-type",
            "grouped_bar",
            "--difficulty",
            "medium",
            "--seed",
            "42",
            "--output-dir",
            str(tmp_path),
        ],
        cwd=BACKEND_DIR,
        capture_output=True,
        text=True,
        check=True,
    )
    task_dir = Path(next(
        line.removeprefix("Generated task: ")
        for line in result.stdout.splitlines()
        if line.startswith("Generated task: ")
    ))
    task = json.loads((task_dir / "task.json").read_text(encoding="utf-8"))
    answer_key = json.loads((task_dir / "answer_key.json").read_text(encoding="utf-8"))
    image = (task_dir / "chart.png").read_bytes()

    assert task["question"]
    assert task["image"] == "chart.png"
    assert "answer" not in task
    assert "seed" not in task
    assert answer_key["seed"] == 42
    assert answer_key["answer"] is not None
    assert image.startswith(b"\x89PNG\r\n\x1a\n")
    assert hashlib.sha256(image).hexdigest() == task["image_sha256"]
