from __future__ import annotations

import numpy as np


def generate_question(chart_type: str, reasoning_type: str, data: dict, rng: np.random.Generator) -> dict:
    labels = data["labels"]
    series = data["series"]
    matrix = np.asarray([item["values"] for item in series], dtype=float)
    tolerance = 0.02

    if reasoning_type == "extremum_localization":
        flat = int(np.argmax(matrix) if rng.random() < 0.5 else np.argmin(matrix))
        series_index, label_index = np.unravel_index(flat, matrix.shape)
        direction = "highest" if matrix[series_index, label_index] == matrix.max() else "lowest"
        prefix = f"{series[series_index]['name']} " if len(series) > 1 else ""
        question = f"Which category has the {direction} value{f' in {prefix.strip()}' if prefix else ''}?"
        return {
            "question": question,
            "answer": labels[label_index],
            "answer_type": "category",
            "tolerance": 0.0,
            "aliases": [labels[label_index].lower()],
        }

    if reasoning_type == "cross_category_delta":
        if chart_type == "grouped_bar":
            label_index = int(rng.integers(0, len(labels)))
            first, second = rng.choice(len(series), size=2, replace=False)
            if matrix[first, label_index] < matrix[second, label_index]:
                first, second = second, first
            delta = float(matrix[first, label_index] - matrix[second, label_index])
            question = (
                f"By how many units did {series[first]['name']} exceed "
                f"{series[second]['name']} in {labels[label_index]}?"
            )
            answer = delta
        else:
            first, second = rng.choice(len(labels), size=2, replace=False)
            answer = float(matrix[0, first] - matrix[0, second])
            question = (
                f"What is the difference between {labels[first]} and {labels[second]} "
                f"(first minus second)?"
            )
        return {"question": question, "answer": round(answer, 4), "answer_type": "number", "tolerance": tolerance}

    if reasoning_type == "trend_slope":
        series_index = int(rng.integers(0, len(series)))
        changes = np.diff(matrix[series_index])
        position = int(np.argmax(changes))
        answer = f"{labels[position]} to {labels[position + 1]}"
        return {
            "question": f"Between which consecutive categories did {series[series_index]['name']} increase the most?",
            "answer": answer,
            "answer_type": "category",
            "tolerance": 0.0,
            "aliases": [answer.lower(), f"{labels[position]}-{labels[position + 1]}".lower()],
        }

    if reasoning_type == "proportional_aggregation":
        chosen = rng.choice(len(labels), size=2, replace=False)
        total = float(matrix.sum())
        answer = float(matrix[:, chosen].sum() / total * 100)
        names = f"{labels[int(chosen[0])]} and {labels[int(chosen[1])]}"
        return {
            "question": f"What combined percentage of the total belongs to {names}?",
            "answer": round(answer, 4),
            "answer_type": "number",
            "unit": "%",
            "tolerance": 0.02,
        }

    if reasoning_type == "threshold_filtering":
        threshold = float(data["threshold"])
        count = int((matrix > threshold).sum())
        return {
            "question": f"How many plotted values are above the threshold of {threshold:g}?",
            "answer": count,
            "answer_type": "number",
            "tolerance": 0.0,
        }

    if reasoning_type == "multi_hop_intersection":
        first = int(rng.integers(0, len(series)))
        second = (first + 1) % len(series)
        position = int(np.argmax(matrix[first]))
        value = float(matrix[second, position])
        return {
            "question": (
                f"At the category where {series[first]['name']} is highest, "
                f"what value does {series[second]['name']} have?"
            ),
            "answer": round(value, 4),
            "answer_type": "number",
            "tolerance": tolerance,
        }

    raise ValueError(f"Unsupported reasoning type: {reasoning_type}")