# Visual Task Factory

Visual Task Factory creates deterministic chart-and-question tasks, scores
candidate answers on the backend, and records evaluation results in SQLite.
The frontend is React + Vite; the API is FastAPI. The API contract is in
[`BACKEND_CONTRACT.md`](BACKEND_CONTRACT.md).

## Run with the backend

Install the frontend dependencies from the repository root:

```powershell
npm install
```

In one terminal, install and start the backend:

```powershell
cd backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

In a second terminal, configure and start the frontend from the repository root:

```powershell
$env:VITE_API_URL="http://127.0.0.1:8000"
$env:VITE_USE_MOCK="false"
npm run dev
```

Open `http://localhost:5173`. The API health check is at `/health`, and
interactive API documentation is at `http://127.0.0.1:8000/docs`.

## One-command local startup

On Windows, run this from the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\start.ps1
```

The script creates an isolated backend virtual environment, installs backend
requirements and lockfile-pinned frontend dependencies when needed, and starts
both servers in backend mode. It copies `backend/.env.example` only when
`backend/.env` does not already exist. Press Ctrl+C to stop the frontend and
backend. To prepare dependencies without starting either server, add
`-SetupOnly`.

## Demo mode

To run the frontend without the backend, set `VITE_USE_MOCK=true` and run
`npm run dev`. Demo-mode model responses are simulated, not benchmark evidence.
The app marks mock-generated tasks, sample evaluations, and simulated model
answers as demo data. In backend mode, task generation, persistence, and manual
answer scoring are real backend operations.

## Optional model provider

Manual answer scoring works without provider credentials. To enable model calls,
copy `backend/.env.example` to `backend/.env` and set
`VTF_MODEL_API_URL`, `VTF_MODEL_API_KEY`, and comma-separated `VTF_MODELS` for an
OpenAI-compatible chat-completions provider. Never commit API keys. The backend
uses the configured CORS origins, database path, and generated-image directory
from the same environment file.

## Features and behavior

- Six reasoning task types, seven chart families, three difficulty levels, and
  optional deterministic seeds.
- Public task APIs withhold answer keys and source data. Manual answers are
  scored server-side; optional model calls receive the question and chart only.
- Twin pairs share the same data, question, and answer while varying the chart
  presentation. Pair results measure visual consistency; they are not
  counterfactual tasks with flipped answers.
- Bounded benchmarks persist individual outcomes and a shared benchmark ID.
- SQLite persistence, diagnostics, and deterministic task-data validation.

The deterministic validator checks generated task data and answer keys against
the stored seed. It is not an independent visual or pixel-level chart audit.
Automated model comparisons require a configured provider; without one, manual
answer scoring remains available. Independent visual answer auditing and hosted
deployment have not been implemented.

## Development checks

```powershell
npm run build
cd backend
python -m pip install -r requirements-dev.txt
python -m pytest -q
```

Generated images and the SQLite database are stored under `backend/static` and
`backend/data` by default. Override those locations with `VTF_GENERATED_DIR` and
`VTF_DATABASE_PATH`.
