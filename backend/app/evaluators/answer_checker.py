from __future__ import annotations

import re
import unicodedata


_NUMBER = re.compile(r"(?<![\w.])[-+]?\d[\d,]*(?:\.\d+)?\s*[kKmMbB]?(?!\w)")
_SCALE = {"k": 1_000.0, "m": 1_000_000.0, "b": 1_000_000_000.0}


def _clean_text(value: str) -> str:
    normalized = unicodedata.normalize("NFKC", value).casefold()
    normalized = re.sub(r"[^\w\s%-]", " ", normalized)
    return " ".join(normalized.split()).strip()


def _extract_number(candidate: str) -> tuple[float | None, str | None]:
    matches = list(_NUMBER.finditer(candidate))
    if len(matches) != 1:
        return None, "unparsed" if not matches else "ambiguous"
    token = matches[0].group(0).strip().replace(",", "")
    suffix = token[-1].casefold() if token[-1].isalpha() else ""
    number = float(token[:-1].strip()) if suffix else float(token)
    return number * _SCALE.get(suffix, 1.0), None


def check_answer(candidate: str, ground_truth: dict) -> dict:
    expected = ground_truth["answer"]
    answer_type = ground_truth.get("answer_type", "category")
    if not isinstance(candidate, str) or not candidate.strip():
        return {
            "correct": False,
            "normalized_answer": None,
            "normalized_error": None,
            "error_category": "unparsed",
        }

    if answer_type == "category":
        normalized = _clean_text(candidate)
        for prefix in ("the answer is ", "answer is ", "category "):
            if normalized.startswith(prefix):
                normalized = normalized[len(prefix):].strip()
        accepted = {_clean_text(str(expected))}
        accepted.update(_clean_text(str(value)) for value in ground_truth.get("aliases", []))
        correct = normalized in accepted
        return {
            "correct": correct,
            "normalized_answer": normalized,
            "normalized_error": None if correct else 1.0,
            "error_category": None if correct else "wrong_label",
        }

    number, parse_error = _extract_number(candidate)
    if number is None:
        return {
            "correct": False,
            "normalized_answer": None,
            "normalized_error": None,
            "error_category": "unparsed" if parse_error == "unparsed" else "ambiguous",
        }

    expected_number = float(expected)
    error = abs(number - expected_number)
    tolerance = float(ground_truth.get("tolerance", 0.02))
    relative_error = error / max(abs(expected_number), 1e-9)
    correct = error == 0 if tolerance <= 0 else relative_error <= tolerance
    return {
        "correct": correct,
        "normalized_answer": number,
        "normalized_error": relative_error,
        "error_category": None if correct else "hallucinated_value",
    }