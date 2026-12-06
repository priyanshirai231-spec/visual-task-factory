import pytest

from app.evaluators.answer_checker import check_answer
from app.services import model_runner


def test_category_alias_and_natural_response_are_accepted():
    result = check_answer(
        "The answer is Category B.",
        {"answer": "B", "answer_type": "category", "aliases": ["b"]},
    )
    assert result["correct"] is True


@pytest.mark.parametrize(
    ("candidate", "expected"),
    [
        ("$42.5K", 42500),
        ("The total is 42,500.", 42500),
    ],
)
def test_numeric_formatting_and_units_are_normalized(candidate, expected):
    result = check_answer(
        candidate,
        {"answer": expected, "answer_type": "number", "tolerance": 0.02},
    )
    assert result["correct"] is True


def test_relative_tolerance_is_bounded():
    truth = {"answer": 100, "answer_type": "number", "tolerance": 0.02}
    assert check_answer("102", truth)["correct"] is True
    assert check_answer("102.1", truth)["correct"] is False


def test_ambiguous_or_unparseable_numeric_output_is_rejected():
    truth = {"answer": 12, "answer_type": "number", "tolerance": 0.02}
    assert check_answer("12 or 13", truth)["error_category"] == "ambiguous"
    assert check_answer("I cannot tell", truth)["error_category"] == "unparsed"


def test_model_runner_sends_only_question_and_optional_chart(monkeypatch, tmp_path):
    from types import SimpleNamespace
    import asyncio

    captured = []

    class Response:
        status_code = 200

        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": "42"}}], "usage": {"total_tokens": 9}}

    class Client:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def post(self, url, json, headers):
            captured.append((url, json, headers))
            return Response()

    monkeypatch.setattr(
        model_runner,
        "settings",
        SimpleNamespace(
            models=("test-vlm",),
            model_api_url="https://provider.example/v1/chat/completions",
            model_api_key="test-key",
        ),
    )
    monkeypatch.setattr(model_runner.httpx, "AsyncClient", lambda **_kwargs: Client())
    image = tmp_path / "chart.png"
    image.write_bytes(b"synthetic-png")

    visible = asyncio.run(model_runner.run_model("test-vlm", "What is shown?", image))
    blind = asyncio.run(model_runner.run_model("test-vlm", "What is shown?", None))
    assert visible.response == "42"
    assert visible.token_usage == 9
    visible_content = captured[0][1]["messages"][0]["content"]
    blind_content = captured[1][1]["messages"][0]["content"]
    assert len(visible_content) == 2
    assert visible_content[0] == {"type": "text", "text": "What is shown?"}
    assert visible_content[1]["type"] == "image_url"
    assert blind_content == [{"type": "text", "text": "What is shown?"}]
    assert "test-key" not in str(captured[0][1])


def test_model_runner_retries_rate_limit_then_succeeds(monkeypatch):
    import asyncio
    from types import SimpleNamespace

    import httpx

    attempts = []
    responses = [
        httpx.Response(429, request=httpx.Request("POST", "https://provider.example")),
        httpx.Response(
            200,
            request=httpx.Request("POST", "https://provider.example"),
            json={"choices": [{"message": {"content": "  17  "}}]},
        ),
    ]

    class Client:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def post(self, *_args, **_kwargs):
            attempts.append(True)
            return responses.pop(0)

    async def no_wait(_seconds):
        return None

    monkeypatch.setattr(
        model_runner,
        "settings",
        SimpleNamespace(
            models=("test-vlm",),
            model_api_url="https://provider.example/v1/chat/completions",
            model_api_key="not-a-real-secret",
        ),
    )
    monkeypatch.setattr(model_runner.httpx, "AsyncClient", lambda **_kwargs: Client())
    monkeypatch.setattr(model_runner.asyncio, "sleep", no_wait)

    result = asyncio.run(model_runner.run_model("test-vlm", "Question?", None))

    assert result.response == "17"
    assert result.token_usage is None
    assert len(attempts) == 2


def test_model_runner_reports_non_retryable_status_without_provider_body(monkeypatch):
    import asyncio
    from types import SimpleNamespace

    import httpx

    class Client:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def post(self, *_args, **_kwargs):
            return httpx.Response(
                401,
                request=httpx.Request("POST", "https://provider.example"),
                text="sensitive provider diagnostics",
            )

    monkeypatch.setattr(
        model_runner,
        "settings",
        SimpleNamespace(
            models=("test-vlm",),
            model_api_url="https://provider.example/v1/chat/completions",
            model_api_key="not-a-real-secret",
        ),
    )
    monkeypatch.setattr(model_runner.httpx, "AsyncClient", lambda **_kwargs: Client())

    with pytest.raises(model_runner.ModelProviderError, match="HTTP 401") as error:
        asyncio.run(model_runner.run_model("test-vlm", "Question?", None))
    assert "sensitive provider diagnostics" not in str(error.value)


def test_model_runner_respects_semaphore_concurrency_limit(monkeypatch):
    import asyncio
    from types import SimpleNamespace

    import httpx

    active = 0
    maximum_active = 0

    class Client:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def post(self, *_args, **_kwargs):
            nonlocal active, maximum_active
            active += 1
            maximum_active = max(maximum_active, active)
            await asyncio.sleep(0.01)
            active -= 1
            return httpx.Response(
                200,
                request=httpx.Request("POST", "https://provider.example"),
                json={"choices": [{"message": {"content": "17"}}]},
            )

    monkeypatch.setattr(
        model_runner,
        "settings",
        SimpleNamespace(
            models=tuple(f"model-{index}" for index in range(5)),
            model_api_url="https://provider.example/v1/chat/completions",
            model_api_key="not-a-real-secret",
        ),
    )
    monkeypatch.setattr(model_runner.httpx, "AsyncClient", lambda **_kwargs: Client())
    monkeypatch.setattr(model_runner, "_semaphore", asyncio.Semaphore(2))

    async def run_all():
        return await asyncio.gather(*(
            model_runner.run_model(model, "Question?", None)
            for model in model_runner.settings.models
        ))

    assert len(asyncio.run(run_all())) == 5
    assert maximum_active == 2
