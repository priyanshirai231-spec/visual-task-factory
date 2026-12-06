# Visual Task Factory API

FastAPI backend for deterministic visual-task generation, backend-only answer
scoring, optional multimodal model execution, and persisted diagnostics. The
versioned API contract is documented in the repository-root `BACKEND_CONTRACT.md`.

## Run locally

From this directory:

```powershell
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

The API listens at `http://127.0.0.1:8000`; OpenAPI documentation is available at
`/docs`. Tests require `python -m pip install -r requirements-dev.txt`, then
`python -m pytest`.

Copy `.env.example` to `.env` to override settings. `VTF_CORS_ORIGINS` accepts a
comma-separated list. `VTF_GENERATED_DIR` and `VTF_DATABASE_PATH` may be absolute
or relative to this backend directory. Images are served at `/generated/`.

## Model provider

Manual scoring works without provider credentials. To enable automated runs, set
`VTF_MODEL_API_URL` to an OpenAI-compatible chat-completions endpoint,
`VTF_MODEL_API_KEY` to its secret key, and `VTF_MODELS` to a comma-separated list
of model IDs accepted by that endpoint. `VTF_MODEL_CONCURRENCY` bounds concurrent
provider requests. Never commit credentials.

## Ground-truth isolation

Public task endpoints return question and image metadata only. Evaluation and
diagnostic APIs do not expose the task's source data. The optional
`/api/v1/debug/{task_id}` route is registered only when `VTF_DEBUG=true` (or
`DEBUG=true`); keep it disabled outside local development.

## Local rendering profile

The proposal targets sub-180 ms chart rendering, under 250 MB process memory, and
approximately 60–90 KB PNGs. A warmed local profile across all 48 supported
chart/reasoning/difficulty combinations, with three seeds per combination,
measured 98.8 ms median and 139.2 ms p95 render time (rendering only, excluding
file writes), with a 173.5 ms maximum. Peak process working set was 118.4 MB.
PNG size was 28.4 KB median and 97.6 KB maximum. These are host-specific
observations, not guarantees; the typical PNG is smaller than the proposal's
approximate size range, while the largest sample is slightly above it.
The renderer uses a fixed 1200-pixel-wide canvas (720 pixels high for easy and
medium; 780 for hard) rather than `bbox_inches="tight"`: profiling the tight crop
raised p95 rendering time to 216.9 ms. Representative fixed-canvas charts were
visually checked for clipping, and easy multi-line value labels are staggered to
avoid overlap.
