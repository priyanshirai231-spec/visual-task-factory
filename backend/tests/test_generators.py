import pytest

from app.generators.chart_generator import (
    CHARTS_BY_REASONING,
    build_task_data,
    generate_chart,
)


@pytest.mark.parametrize(
    ("reasoning_type", "chart_types"),
    list(CHARTS_BY_REASONING.items()),
)
def test_generated_questions_and_answers_are_seed_deterministic(reasoning_type, chart_types):
    for chart_type in chart_types:
        first = build_task_data(chart_type, reasoning_type, "medium", 7123)
        second = build_task_data(chart_type, reasoning_type, "medium", 7123)
        assert first == second
        assert first["question"]
        assert first["answer"] is not None
        assert first["chart_type"] == chart_type
        assert first["reasoning_type"] == reasoning_type


@pytest.mark.parametrize("difficulty", ["easy", "medium", "hard"])
def test_difficulty_changes_dataset_size(difficulty):
    expected = {"easy": 5, "medium": 7, "hard": 10}[difficulty]
    generated = build_task_data("bar", "extremum_localization", difficulty, 19)
    assert len(generated["labels"]) == expected


def test_unsupported_chart_taxonomy_is_rejected():
    with pytest.raises(ValueError, match="not supported"):
        build_task_data("pie", "trend_slope", "easy", 1)


def test_easy_multiline_value_labels_stagger_in_point_value_order(monkeypatch):
    from matplotlib.axes import Axes
    import app.generators.chart_generator as chart_generator

    captured = []
    original_annotate = Axes.annotate

    def capture_annotation(self, text, xy, *args, **kwargs):
        captured.append((xy[0], xy[1], kwargs["xytext"][1]))
        return original_annotate(self, text, xy, *args, **kwargs)

    monkeypatch.setattr(Axes, "annotate", capture_annotation)
    task = build_task_data("multi_line", "trend_slope", "easy", 77)
    chart_generator._render_png(task, "easy")

    for position in range(len(task["labels"])):
        points = sorted(
            (value, offset)
            for x_position, value, offset in captured
            if x_position == position
        )
        offsets = [offset for _value, offset in points]
        assert len(offsets) == 3
        assert offsets == sorted(set(offsets))


@pytest.mark.parametrize(
    ("chart_type", "reasoning_type"),
    [
        (chart_type, reasoning_type)
        for reasoning_type, chart_types in CHARTS_BY_REASONING.items()
        for chart_type in chart_types
    ],
)
@pytest.mark.parametrize("difficulty", ["easy", "medium", "hard"])
def test_supported_chart_reasoning_difficulty_combinations_render(
    tmp_path, monkeypatch, chart_type, reasoning_type, difficulty
):
    from types import SimpleNamespace
    import app.generators.chart_generator as chart_generator

    monkeypatch.setattr(chart_generator, "settings", SimpleNamespace(generated_dir=tmp_path))
    result = generate_chart(chart_type, reasoning_type, difficulty, 77)
    image_path = tmp_path / result["filename"]
    image = image_path.read_bytes()
    pixels = chart_generator.plt.imread(image_path)
    assert image.startswith(b"\x89PNG\r\n\x1a\n")
    expected_height = 780 if difficulty == "hard" else 720
    assert pixels.shape == (expected_height, 1200, 4)
    assert pixels[:, :, :3].std() > 0
    assert len(result["data"]["labels"]) == {"easy": 5, "medium": 7, "hard": 10}[difficulty]
    assert result["ground_truth"]["answer"] is not None
