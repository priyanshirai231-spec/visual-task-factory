from contextlib import contextmanager
import json
import sqlite3
from collections.abc import Iterator
from typing import Any
from uuid import uuid4

from app.config import settings


DATABASE_PATH = settings.database_path
_TASK_COLUMNS = {
    "chart_type": "TEXT NOT NULL DEFAULT 'bar'",
    "reasoning_type": "TEXT NOT NULL DEFAULT 'extremum_localization'",
    "difficulty": "TEXT NOT NULL DEFAULT 'medium'",
    "seed": "INTEGER NOT NULL DEFAULT 0",
    "data_json": "TEXT NOT NULL DEFAULT '{}'",
    "pair_id": "TEXT",
}
_EVALUATION_COLUMNS = {
    "benchmark_id": "TEXT",
}


def _connect() -> sqlite3.Connection:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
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
    columns = {row["name"] for row in connection.execute("PRAGMA table_info(tasks)")}
    for name, definition in _TASK_COLUMNS.items():
        if name not in columns:
            connection.execute(f"ALTER TABLE tasks ADD COLUMN {name} {definition}")
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS evaluations (
            evaluation_id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            model TEXT NOT NULL,
            response TEXT,
            is_correct INTEGER,
            status TEXT NOT NULL,
            error_category TEXT,
            latency_ms REAL,
            token_usage INTEGER,
            blind INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(task_id) REFERENCES tasks(task_id)
        )
        """
    )
    evaluation_columns = {
        row["name"] for row in connection.execute("PRAGMA table_info(evaluations)")
    }
    for name, definition in _EVALUATION_COLUMNS.items():
        if name not in evaluation_columns:
            connection.execute(f"ALTER TABLE evaluations ADD COLUMN {name} {definition}")
    connection.execute(
        "CREATE INDEX IF NOT EXISTS idx_evaluations_created ON evaluations(created_at)"
    )
    connection.execute(
        "CREATE INDEX IF NOT EXISTS idx_evaluations_model ON evaluations(model)"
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
    save_tasks([(task_id, task)])


def save_tasks(tasks: list[tuple[str, dict[str, Any]]]) -> None:
    with _connection() as connection:
        connection.executemany(
            """
            INSERT INTO tasks (
                task_id, filename, question, category, ground_truth_json,
                chart_type, reasoning_type, difficulty, seed, data_json, pair_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    task_id,
                    task["filename"],
                    task["question"],
                    task["reasoning_type"],
                    json.dumps(task["ground_truth"]),
                    task["chart_type"],
                    task["reasoning_type"],
                    task["difficulty"],
                    task["seed"],
                    json.dumps(task["data"]),
                    task.get("pair_id"),
                )
                for task_id, task in tasks
            ],
        )


def get_task(task_id: str) -> dict[str, Any] | None:
    with _connection() as connection:
        row = connection.execute(
            "SELECT * FROM tasks WHERE task_id = ?",
            (task_id,),
        ).fetchone()
    if row is None:
        return None
    return {
        "task_id": row["task_id"],
        "filename": row["filename"],
        "question": row["question"],
        "category": row["category"],
        "reasoning_type": row["reasoning_type"],
        "chart_type": row["chart_type"],
        "difficulty": row["difficulty"],
        "seed": row["seed"],
        "pair_id": row["pair_id"],
        "data": json.loads(row["data_json"] or "{}"),
        "ground_truth": json.loads(row["ground_truth_json"]),
        "created_at": row["created_at"],
    }


def save_evaluation(
    *,
    task: dict[str, Any],
    model: str,
    response: str | None,
    is_correct: bool | None,
    status: str,
    error_category: str | None = None,
    latency_ms: float | None = None,
    token_usage: int | None = None,
    blind: bool = False,
    benchmark_id: str | None = None,
) -> dict[str, Any]:
    record = {
        "id": str(uuid4()),
        "task_id": task["task_id"],
        "model": model,
        "response": response,
        "correct": is_correct,
        "status": status,
        "error_category": error_category,
        "latency_ms": latency_ms,
        "token_usage": token_usage,
        "blind": blind,
        "benchmark_id": benchmark_id,
    }
    with _connection() as connection:
        connection.execute(
            """
            INSERT INTO evaluations (
                evaluation_id, task_id, model, response, is_correct, status,
                error_category, latency_ms, token_usage, blind, benchmark_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["id"],
                record["task_id"],
                model,
                response,
                None if is_correct is None else int(is_correct),
                status,
                error_category,
                latency_ms,
                token_usage,
                int(blind),
                benchmark_id,
            ),
        )
    return record


def list_evaluations(limit: int = 10000) -> list[dict[str, Any]]:
    with _connection() as connection:
        rows = connection.execute(
            """
            SELECT e.evaluation_id, e.task_id, e.model, e.response, e.is_correct,
                   e.status, e.error_category, e.latency_ms, e.token_usage,
                   e.blind, e.created_at, e.benchmark_id, t.category, t.chart_type,
                   t.reasoning_type, t.difficulty, t.pair_id
            FROM evaluations e
            JOIN tasks t ON t.task_id = e.task_id
            ORDER BY e.created_at DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [
        {
            "id": row["evaluation_id"],
            "task_id": row["task_id"],
            "model": row["model"],
            "response": row["response"],
            "correct": None if row["is_correct"] is None else bool(row["is_correct"]),
            "status": row["status"],
            "error_category": row["error_category"],
            "latency_ms": row["latency_ms"],
            "token_usage": row["token_usage"],
            "blind": bool(row["blind"]),
            "benchmark_id": row["benchmark_id"],
            "created_at": row["created_at"],
            "category": row["category"],
            "chart_type": row["chart_type"],
            "reasoning_type": row["reasoning_type"],
            "difficulty": row["difficulty"],
            "pair_id": row["pair_id"],
        }
        for row in rows
    ]


def count_tasks() -> int:
    with _connection() as connection:
        return int(connection.execute("SELECT COUNT(*) FROM tasks").fetchone()[0])


def list_tasks(limit: int = 10000) -> list[dict[str, Any]]:
    with _connection() as connection:
        rows = connection.execute(
            "SELECT task_id FROM tasks ORDER BY created_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [task for row in rows if (task := get_task(row["task_id"])) is not None]
