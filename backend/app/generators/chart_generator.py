from __future__ import annotations

from io import BytesIO
from pathlib import Path
import secrets

import matplotlib
matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np

from app.config import settings
from app.generators.question_generator import generate_question


CHART_TYPES = ("bar", "grouped_bar", "line", "multi_line", "pie", "scatter", "stacked_bar")
REASONING_TYPES = (
    "extremum_localization",
    "cross_category_delta",
    "trend_slope",
    "proportional_aggregation",
    "threshold_filtering",
    "multi_hop_intersection",
)
DIFFICULTIES = ("easy", "medium", "hard")
CHARTS_BY_REASONING = {
    "extremum_localization": ("bar", "pie", "line", "scatter"),
    "cross_category_delta": ("bar", "grouped_bar", "line"),
    "trend_slope": ("line", "multi_line"),
    "proportional_aggregation": ("pie", "stacked_bar"),
    "threshold_filtering": ("bar", "scatter", "line"),
    "multi_hop_intersection": ("grouped_bar", "multi_line"),
}
_LABELS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
_COLORS = ("#0072B2", "#E69F00", "#009E73", "#CC79A7")


def build_task_data(
    chart_type: str,
    reasoning_type: str,
    difficulty: str,
    seed: int,
) -> dict:
    if chart_type not in CHART_TYPES:
        raise ValueError(f"Unsupported chart type: {chart_type}")
    if reasoning_type not in CHARTS_BY_REASONING:
        raise ValueError(f"Unsupported reasoning type: {reasoning_type}")
    if chart_type not in CHARTS_BY_REASONING[reasoning_type]:
        raise ValueError(f"{reasoning_type} is not supported for {chart_type}")
    if difficulty not in DIFFICULTIES:
        raise ValueError(f"Unsupported difficulty: {difficulty}")

    rng = np.random.default_rng(seed)
    count = {"easy": 5, "medium": 7, "hard": 10}[difficulty]
    series_count = 2 if chart_type in ("grouped_bar", "stacked_bar") else (
        3 if chart_type == "multi_line" else 1
    )
    labels = list(_LABELS[:count])
    matrix = rng.integers(18, 96, size=(series_count, count))
    if reasoning_type == "trend_slope":
        increments = np.vstack([
            rng.choice(np.arange(2, 20), size=count - 1, replace=False)
            for _ in range(series_count)
        ])
        matrix = np.concatenate(
            [np.full((series_count, 1), 30), 30 + np.cumsum(increments, axis=1)],
            axis=1,
        )
    series = [
        {"name": f"Series {chr(65 + index)}", "values": matrix[index].astype(int).tolist()}
        for index in range(series_count)
    ]
    task_data = {
        "labels": labels,
        "series": series,
        "threshold": int(np.median(matrix)),
        "seed": seed,
    }
    question = generate_question(chart_type, reasoning_type, task_data, rng)
    if (
        difficulty == "easy"
        and chart_type != "stacked_bar"
        and question["answer_type"] == "number"
        and question.get("unit") != "%"
    ):
        question["tolerance"] = 0.0
    return {**task_data, **question, "chart_type": chart_type, "reasoning_type": reasoning_type}


def _render_png(task_data: dict, difficulty: str, variant: str = "standard") -> bytes:
    chart_type = task_data["chart_type"]
    labels = task_data["labels"]
    series = task_data["series"]
    colors = _COLORS[1:] + _COLORS[:1] if variant == "twin" else _COLORS
    fig, ax = plt.subplots(figsize=(8, 4.8 if difficulty != "hard" else 5.2), dpi=150)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")
    x = np.arange(len(labels))
    width = 0.78 / len(series)
    values = np.array([item["values"] for item in series], dtype=float)
    label_offsets = np.full(values.shape, 5.0)
    if difficulty == "easy" and len(series) > 1:
        for position in range(len(labels)):
            for rank, series_index in enumerate(np.argsort(values[:, position], kind="stable")):
                label_offsets[series_index, position] = 5 + rank * 11

    if chart_type == "pie":
        ax.pie(
            values[0],
            labels=labels,
            autopct="%1.0f%%" if difficulty == "easy" else None,
            colors=colors,
            startangle=90,
            wedgeprops={"linewidth": 1, "edgecolor": "white"},
        )
    elif chart_type in ("bar", "grouped_bar", "stacked_bar"):
        if chart_type == "stacked_bar":
            bottom = np.zeros(len(labels))
            for index, item in enumerate(series):
                ax.bar(x, item["values"], bottom=bottom, color=colors[index], label=item["name"])
                bottom += np.asarray(item["values"])
        elif chart_type == "grouped_bar":
            for index, item in enumerate(series):
                positions = x + (index - (len(series) - 1) / 2) * width
                ax.bar(positions, item["values"], width, color=colors[index], label=item["name"])
        else:
            ax.bar(x, values[0], color=colors[0], width=0.62)
        if difficulty == "easy" and chart_type != "stacked_bar":
            for container in ax.containers:
                ax.bar_label(container, padding=2, fontsize=8)
    elif chart_type in ("line", "multi_line"):
        for index, item in enumerate(series):
            ax.plot(
                x,
                item["values"],
                marker="o",
                linewidth=2,
                color=colors[index],
                label=item["name"] if len(series) > 1 else None,
            )
            if difficulty == "easy":
                for position, value in enumerate(item["values"]):
                    ax.annotate(
                        str(value),
                        (position, value),
                        xytext=(0, label_offsets[index, position]),
                        textcoords="offset points",
                        ha="center",
                        fontsize=7,
                    )
    elif chart_type == "scatter":
        ax.scatter(x, values[0], color=colors[0], s=52)
        if difficulty == "easy":
            for position, value in zip(x, values[0]):
                ax.annotate(str(int(value)), (position, value), xytext=(0, 6), textcoords="offset points", ha="center", fontsize=8)

    if chart_type != "pie":
        ax.set_xticks(x, labels)
        if difficulty == "medium":
            ax.tick_params(axis="x", labelrotation=45 if variant == "twin" else 35)
        elif difficulty == "hard":
            ax.tick_params(axis="x", labelrotation=55 if variant == "twin" else 45, labelsize=8)
        elif variant == "twin":
            ax.tick_params(axis="x", labelrotation=15)
        if difficulty == "hard" and chart_type != "stacked_bar":
            low = float(np.min(values))
            ax.set_ylim(max(0, low * 0.45), float(np.max(values)) * 1.18)
        else:
            ax.set_ylim(bottom=0)
        ax.grid(axis="y", alpha=0.45 if difficulty != "hard" else 0.2)
        ax.set_axisbelow(True)
        if len(series) > 1:
            ax.legend(frameon=False, loc="best")
    ax.set_title(f"{chart_type.replace('_', ' ').title()} Chart", loc="left", fontsize=12, pad=12)
    output = BytesIO()
    fig.savefig(output, format="png", dpi=150, metadata={"Software": "Visual Task Factory"})
    image = output.getvalue()
    plt.close(fig)
    fig.clear()
    return image


def generate_chart(
    chart_type: str = "bar",
    reasoning_type: str = "extremum_localization",
    difficulty: str = "medium",
    seed: int | None = None,
    variant: str = "standard",
    output_dir: str | Path | None = None,
) -> dict:
    if variant not in ("standard", "twin"):
        raise ValueError(f"Unsupported rendering variant: {variant}")
    actual_seed = secrets.randbits(32) if seed is None else seed
    task_data = build_task_data(chart_type, reasoning_type, difficulty, actual_seed)
    image = _render_png(task_data, difficulty, variant)
    filename = f"chart_{secrets.token_hex(12)}.png"
    target_dir = settings.generated_dir if output_dir is None else Path(output_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    target = target_dir / filename
    target.write_bytes(image)
    return {
        "filename": filename,
        "question": task_data["question"],
        "ground_truth": {
            "answer": task_data["answer"],
            "answer_type": task_data["answer_type"],
            "tolerance": task_data["tolerance"],
            "unit": task_data.get("unit"),
            "aliases": task_data.get("aliases", []),
        },
        "data": {
            "labels": task_data["labels"],
            "series": task_data["series"],
            "threshold": task_data["threshold"],
        },
        "seed": actual_seed,
        "chart_type": chart_type,
        "reasoning_type": reasoning_type,
        "difficulty": difficulty,
        "variant": variant,
        "change_note": (
            "Same question and data, with an alternate series palette and axis-label rotation."
            if variant == "twin" else None
        ),
    }
