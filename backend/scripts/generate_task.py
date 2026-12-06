from argparse import ArgumentParser
import hashlib
import json
from pathlib import Path
import sys
from uuid import uuid4


BACKEND_DIR = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.generators.chart_generator import CHART_TYPES, DIFFICULTIES, REASONING_TYPES, generate_chart


def _write_json(path: Path, value: dict) -> None:
    path.write_text(json.dumps(value, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def main() -> None:
    parser = ArgumentParser(description="Generate one task with the Visual Task Factory backend.")
    parser.add_argument("--chart-type", choices=CHART_TYPES, default="bar")
    parser.add_argument("--reasoning-type", choices=REASONING_TYPES, default="extremum_localization")
    parser.add_argument("--difficulty", choices=DIFFICULTIES, default="medium")
    parser.add_argument("--seed", type=int, help="Optional reproducibility seed (unsigned 32-bit integer).")
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=REPOSITORY_ROOT / "generated_tasks",
        help="Directory under which a unique task folder will be created.",
    )
    args = parser.parse_args()

    if args.seed is not None and not 0 <= args.seed <= 4_294_967_295:
        parser.error("--seed must be an unsigned 32-bit integer")

    task_dir = args.output_dir / f"task-{uuid4().hex[:8]}"
    try:
        generated = generate_chart(
            chart_type=args.chart_type,
            reasoning_type=args.reasoning_type,
            difficulty=args.difficulty,
            seed=args.seed,
            output_dir=task_dir,
        )
    except ValueError as exc:
        parser.error(str(exc))

    image_path = task_dir / generated["filename"]
    image_bytes = image_path.read_bytes()
    image_path.rename(task_dir / "chart.png")
    task = {
        "task_id": task_dir.name,
        "question": generated["question"],
        "reasoning_type": generated["reasoning_type"],
        "chart_type": generated["chart_type"],
        "difficulty": generated["difficulty"],
        "image": "chart.png",
        "image_sha256": hashlib.sha256(image_bytes).hexdigest(),
        "image_size_bytes": len(image_bytes),
    }
    answer_key = {
        "task_id": task["task_id"],
        "seed": generated["seed"],
        **generated["ground_truth"],
    }
    _write_json(task_dir / "task.json", task)
    _write_json(task_dir / "answer_key.json", answer_key)
    (task_dir / "README.md").write_text(
        "# Generated task\n\n"
        "`task.json` and `chart.png` are model-facing. "
        "`answer_key.json` contains private ground truth and must not be sent to a model.\n",
        encoding="utf-8",
    )
    print(f"Generated task: {task_dir}")
    print(f"Question: {task['question']}")
    print(f"Chart: {task_dir / 'chart.png'}")
    print(f"Answer key (keep private): {task_dir / 'answer_key.json'}")


if __name__ == "__main__":
    main()
