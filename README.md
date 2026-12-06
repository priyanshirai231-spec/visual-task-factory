# Visual Task Factory

Visual Task Factory creates deterministic chart-and-question tasks, scores
candidate answers on the backend, and records evaluation results in SQLite.
The frontend is React + Vite; the API is FastAPI. The API contract is in
[`BACKEND_CONTRACT.md`](BACKEND_CONTRACT.md). See
[`ARCHITECTURE.md`](ARCHITECTURE.md) for the architecture diagram.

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
answer scoring are real backend operations. Use **Reset demo** in the sidebar
to clear this browser's demo tasks and evaluations and restore the fresh
showcase state; backend data is not affected.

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
- The Dashboard includes a recent-task feed with the generated chart images.

The deterministic validator checks generated task data and answer keys against
the stored seed. It is not an independent visual or pixel-level chart audit.
Automated model comparisons require a configured provider; without one, manual
answer scoring remains available. Independent visual answer auditing and hosted
deployment have not been implemented.

## Sample task package

The repository includes a reproducible ZIP of backend-generated sample tasks at
[`sample_tasks/visual_task_factory_sample_tasks.zip`](sample_tasks/visual_task_factory_sample_tasks.zip).
It covers every supported reasoning/chart/difficulty combination. The archive
keeps questions and chart images in `tasks.json` and `images/`, with ground-truth
answers and reproduction seeds in a separate `answer_key.json`; never send the
answer key to a model.

Regenerate it from the repository root with:

```powershell
cd backend
python scripts\export_sample_task_package.py
```

## Generate a task from the CLI

From the repository root, run:

```powershell
cd backend
python scripts\generate_task.py --reasoning-type cross_category_delta --chart-type grouped_bar --difficulty medium --seed 42
```

The command creates a unique folder under `generated_tasks` containing the
chart and model-facing `task.json`, plus a separate `answer_key.json` with the
ground truth and seed. Never send the answer key to a model.

## Development checks

```powershell
npm run build
New-Item -ItemType Directory -Force .\validation | Out-Null
cd backend
python -m pip install -r requirements-dev.txt
python -m pytest -q --junitxml ..\validation\backend-tests.xml 2>&1 |
  Tee-Object -FilePath ..\validation\backend-tests.txt
```

Generated images and the SQLite database are stored under `backend/static` and
`backend/data` by default. Override those locations with `VTF_GENERATED_DIR` and
`VTF_DATABASE_PATH`.
