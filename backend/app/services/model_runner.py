from __future__ import annotations

import asyncio
import base64
from dataclasses import dataclass
from pathlib import Path
import time

import httpx

from app.config import settings


class ModelProviderError(RuntimeError):
    pass


@dataclass(frozen=True)
class ModelResult:
    response: str
    latency_ms: float
    token_usage: int | None


_semaphore = asyncio.Semaphore(settings.model_concurrency)


async def run_model(model: str, question: str, image_path: Path | None) -> ModelResult:
    if model not in settings.models:
        raise ModelProviderError(f"Model '{model}' is not configured")
    if not settings.model_api_url or not settings.model_api_key:
        raise ModelProviderError("Model provider credentials are not configured")

    content: list[dict] = [{"type": "text", "text": question}]
    if image_path is not None:
        image_data = base64.b64encode(image_path.read_bytes()).decode("ascii")
        content.append({
            "type": "image_url",
            "image_url": {"url": f"data:image/png;base64,{image_data}"},
        })
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": content}],
        "temperature": 0,
    }
    headers = {"Authorization": f"Bearer {settings.model_api_key}"}
    started = time.perf_counter()
    async with _semaphore:
        for attempt in range(3):
            try:
                async with httpx.AsyncClient(timeout=60) as client:
                    response = await client.post(settings.model_api_url, json=payload, headers=headers)
                if response.status_code == 429 or response.status_code >= 500:
                    if attempt < 2:
                        await asyncio.sleep(0.25 * (2**attempt))
                        continue
                response.raise_for_status()
                body = response.json()
                text = body["choices"][0]["message"]["content"]
                if isinstance(text, list):
                    text = " ".join(
                        part.get("text", "") for part in text if isinstance(part, dict)
                    )
                if not isinstance(text, str) or not text.strip():
                    raise ModelProviderError("Model provider returned an empty answer")
                usage = body.get("usage", {}).get("total_tokens")
                return ModelResult(
                    response=text.strip(),
                    latency_ms=(time.perf_counter() - started) * 1000,
                    token_usage=int(usage) if usage is not None else None,
                )
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code == 429 or exc.response.status_code >= 500:
                    if attempt < 2:
                        await asyncio.sleep(0.25 * (2**attempt))
                        continue
                raise ModelProviderError(
                    f"Model provider request failed with HTTP {exc.response.status_code}"
                ) from exc
            except (httpx.HTTPError, KeyError, ValueError) as exc:
                raise ModelProviderError("Model provider request failed") from exc
    raise ModelProviderError("Model provider request failed after retries")
