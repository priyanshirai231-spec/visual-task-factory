from contextlib import contextmanager
import json
import sqlite3
from collections.abc import Iterator
from typing import Any

from app.config import settings


DATABASE_PATH = settings.database_path


def _connect() -> sqlite3.Connection:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH, timeout=5)
    connection.row_factory = sqlite3.Row
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS tasks (
            task_id TEXT PRIMARY KEY,
            filename TEXT NOT NULL,
            question TEXT NOT NULL,
            category TEXT NOT NULL,
            ground_truth_json TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    return connection


@contextmanager
def _connection() -> Iterator[sqlite3.Connection]:
    connection = _connect()
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def save_task(task_id: str, task: dict[str, Any]) -> None:
    with _connection() as connection:
        connection.execute(
            """
            INSERT INTO tasks (
                task_id, filename, question, category, ground_truth_json
            ) VALUES (?, ?, ?, ?, ?)
            """,
            (
                task_id,
                task["filename"],
                task["question"],
                task["category"],
                json.dumps(task["ground_truth"]),
            ),
        )


def get_task(task_id: str) -> dict[str, Any] | None:
    with _connection() as connection:
        row = connection.execute(
            """
            SELECT task_id, filename, question, category, ground_truth_json
            FROM tasks
            WHERE task_id = ?
            """,
            (task_id,),
        ).fetchone()

    if row is None:
        return None

    return {
        "task_id": row["task_id"],
        "filename": row["filename"],
        "question": row["question"],
        "category": row["category"],
        "ground_truth": json.loads(row["ground_truth_json"]),
    }
