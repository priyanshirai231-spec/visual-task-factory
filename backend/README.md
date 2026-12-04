# Visual Task Factory API — Phase 1

The backend is a FastAPI service for generating visual benchmark tasks. The current generator produces one chart-understanding task type; the frontend's `category` and `difficulty` request fields are accepted for compatibility but do not change the generated chart yet.

## Run locally

From this directory, install the backend dependencies and start the API:

```powershell
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

The API listens at `http://127.0.0.1:8000`. Interactive Swagger UI is at `/docs`, ReDoc at `/redoc`, and the OpenAPI schema at `/openapi.json`.

Copy `.env.example` to `.env` to override settings. `VTF_CORS_ORIGINS` accepts a comma-separated origin list; it defaults to `http://localhost:5173`. `VTF_GENERATED_DIR` can be absolute or relative to this backend directory. Generated image files are served from `/generated/`.

## REST surface

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/` | API status |
| `GET` | `/health` | Process health |
| `POST` | `/tasks/generate` | Generate a task; accepts optional `category` and `difficulty` strings |
| `GET` | `/debug/{task_id}` | Get in-memory task ground truth |
| `GET` | `/generated/{filename}` | Serve a generated image |

`POST /generate` remains as a hidden-from-OpenAPI legacy alias of `POST /tasks/generate`. Generated tasks are held in memory and are lost when the process restarts. A missing debug task returns HTTP 404. API errors use the JSON shape `{"error":{"code":"...","message":"...","details":null}}`; validation errors include an array in `details`.

## Tests

Install test dependencies with `python -m pip install -r requirements-dev.txt`, then run:

```powershell
python -m pytest
```
