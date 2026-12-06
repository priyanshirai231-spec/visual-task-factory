from argparse import ArgumentParser
from pathlib import Path
import sys


BACKEND_DIR = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.services.sample_package import create_sample_task_package


def main() -> None:
    parser = ArgumentParser(description="Export a reproducible backend-generated sample task package.")
    parser.add_argument(
        "--output",
        type=Path,
        default=REPOSITORY_ROOT / "sample_tasks" / "visual_task_factory_sample_tasks.zip",
        help="ZIP output path (default: sample_tasks/visual_task_factory_sample_tasks.zip)",
    )
    parser.add_argument("--seed", type=int, default=20_261_206, help="First unsigned 32-bit task seed.")
    args = parser.parse_args()
    try:
        output = create_sample_task_package(args.output, args.seed)
    except ValueError as exc:
        parser.error(str(exc))
    print(f"Created sample package: {output}")


if __name__ == "__main__":
    main()
