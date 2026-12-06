# Visual Task Factory: Full-Stack Implementation Plan

## Goal and project assessment

Complete the backend described in the Track 2 proposal and connect it to the existing React dashboard, preserving the current product experience wherever practical. The backend is the source of truth for generated data, answer keys, scoring, model runs, and diagnostic results. The browser must never receive answer keys or raw generation data before scoring.

The project already has a Vite/React frontend, a FastAPI application, generated-image serving, a SQLite task store, and a small API test suite. The current backend is a prototype: its chart generator uses Python `random` and Pillow to make only labeled bar charts; generation ignores the requested category and difficulty; the request has no seed; and `/debug/{task_id}` exposes stored answers without a production gate. The question generator, answer checker, and evaluation route modules are empty. There are no backend model-run, benchmark, diagnostics, or security-isolation tests.

The frontend already has generator, twin, testing, results, and analytics pages, plus mock mode. Its real-backend client expects capabilities, twin generation, `/evals/run`, `/metrics`, and `/validation`, which the current backend does not provide. It also has five UI question categories rather than the proposal's six reasoning taxonomies. `BACKEND_CONTRACT.md` is referenced by the README and UI but is absent. Keep demo mode clearly labeled as simulated; do not treat demo output as real benchmark evidence.

## Guardrails and implementation decisions

- Use the proposal's existing stack: Python, FastAPI, Pydantic, NumPy, Matplotlib, SQLite, and the existing React/Vite frontend. Do not add a queue, cache server, model SDK, or other platform. Use asynchronous HTTP calls for model APIs; add only a small HTTP client dependency if the existing runtime dependencies do not provide one.
- Use SQLAlchemy only if matching the proposal's ORM-based persistence is required; SQLite is already in place, so preserve the current database and data where feasible.
- Keep `/api/v1` as the canonical public API. Update the frontend API adapter to it rather than redesigning pages. Retain a legacy alias only if it is needed for compatibility during the transition.
- Public task responses contain task identifiers, question text, task attributes, and image URLs only. Answer keys and raw matrices remain backend-only, including in error details, logs, exports, and model-provider requests.
- Use the proposal's six reasoning taxonomies and chart families. Preserve existing twin/pair behavior only as a backend compatibility feature for the current Twins and pair-accuracy UI; it must not replace the proposal's single-task evaluation path.
- Make real-backend failures visible. Do not silently substitute browser-local scores or simulated model responses when the user has selected backend mode.

## Step-by-step delivery

### 1. Lock down the API contract and runnable baseline

Document request/response schemas, status codes, canonical `/api/v1` paths, public/private fields, and error formats before adding endpoints. Reconcile the contract with the current UI data needs: task identifiers and image URLs, six reasoning categories, difficulty, optional twin metadata, manual answer submission, an individual model run for the Testing page, benchmark progress/results, and diagnostic data.

Update the missing `BACKEND_CONTRACT.md` reference or replace it with the actual contract document. Record the supported local startup commands, environment variables, and which outputs are simulated versus real. Confirm that the existing frontend and backend start independently before integration changes.

**Done when:** one reviewed API contract describes the proposal's endpoint surface and the minimum additional compatibility needed by existing pages.

### 2. Implement deterministic task and question generation

Replace the current unseeded Pillow-only generator with the proposal's NumPy and Matplotlib pipeline. Set Matplotlib to the non-interactive Agg backend, use `numpy.random.Generator` initialized from the request seed, and generate the data matrix, question, typed answer key, and chart from the same task object.

Implement chart generation for bar, grouped bar, line, multi-line, pie, and scatter charts. Support the six taxonomies: extremum/localization, cross-category delta, trend/slope inference, proportional aggregation, threshold filtering, and multi-hop intersection. Validate supported chart/taxonomy combinations; reject unsupported combinations instead of returning a different task silently.

Apply the requested difficulty tiers to category counts, labels, annotations, legends, axis baselines, and visual clutter. Make rendering robust to long labels and varied aspect ratios. Keep the data matrix and ground truth attached to the internal task representation, never the public schema. If a task includes a twin for the existing UI, derive it deterministically from the same task data and record exactly what changed.

**Done when:** identical chart/taxonomy/difficulty/seed inputs reproduce identical data and answers; all supported combinations render a legible PNG and have a valid question/answer pair.

### 3. Persist task records and evaluation history

Extend the existing SQLite store to persist task metadata, seed, chart/taxonomy/difficulty, image location, private data/answer key, timestamps, model-run details, and benchmark grouping. Keep the database file and generated assets in the existing configurable backend locations. Define clear ownership of task/image deletion and ensure a failed database write does not leave an orphaned image.

Use the proposal's SQLAlchemy approach if the implementation adopts its ORM requirement; otherwise document why the existing `sqlite3` store is retained and cover it with equivalent persistence tests. Do not add a migration framework unless schema evolution makes it necessary.

**Done when:** tasks and evaluation runs remain available after an application restart, and public reads cannot serialize private columns.

### 4. Add secure, versioned task APIs and application configuration

Add validated Pydantic request/response models and mount the versioned router. Implement:

| Endpoint | Responsibility |
| --- | --- |
| `POST /api/v1/tasks/generate` | Generate and persist a task; return public metadata, question, and image URL |
| `GET /api/v1/tasks/{task_id}` | Return public task metadata without data arrays or answers |
| `POST /api/v1/evaluate/submit` | Score a supplied candidate answer on the backend |
| `POST /api/v1/evaluate/benchmark` | Start a bounded evaluation suite and persist its outcomes |
| `GET /api/v1/reports/diagnostics` | Return persisted aggregates by model, chart family, reasoning skill, difficulty, and failure category |

Add the individual model-run operation required by the existing Testing page, either as a documented single-task mode of the benchmark/evaluation API or as one narrowly scoped endpoint. Preserve the existing FastAPI error shape where possible and return 404 for missing tasks. Add a `DEBUG` setting that defaults off in production; remove `/debug` from the public router and only register any ground-truth inspection route when explicitly enabled. Ensure debug mode cannot be accidentally enabled by a production default.

Configure CORS from environment settings, static image serving, database and asset paths, and provider credentials. Keep secrets out of responses and logs. Review generated filename/path handling and request size limits.

**Done when:** the versioned API matches the contract, private data stays private when `DEBUG=false`, and generated images can be opened from their returned URLs.

### 5. Implement answer normalization and scoring

Complete `app/evaluators/answer_checker.py` as a backend-only evaluator. Support typed numeric and categorical answers; normalize whitespace, commas, percent/currency units, common aliases, and model response filler without accepting ambiguous or unrelated numbers. Apply exact matching for directly labeled chart answers and the proposal's configurable relative/absolute tolerance for unannotated numeric answers (default relative tolerance 2%). Return correctness and normalized error details suitable for metrics, not the answer key.

Add failure classification only where evidence supports it (for example, matching a known distractor); otherwise use an explicit generic/unparsed category rather than guessing why a model failed.

**Done when:** unit and mutation tests cover correct formatting variants, boundary tolerances, wrong/ambiguous outputs, categorical aliases, and deliberately injected errors.

### 6. Add blind model execution and bounded benchmarking

Implement `ModelRunnerService` behind a provider-neutral interface. Configure supported providers and model IDs using environment variables; never send raw matrices, answer keys, or hidden metadata—only the rendered image and question. Use asynchronous requests, bounded semaphore concurrency, timeouts, limited exponential backoff for retryable failures, and deterministic response caching only when its key includes the full model/prompt/image identity and cache behavior is documented. Record latency, token usage when provided, provider/model, response, and failure status.

Benchmark requests must have explicit task/model limits and report partial provider failures instead of claiming success. Do not fabricate model names, answers, token counts, or comparative results. Keep manual candidate-answer scoring available when no provider credentials are configured.

**Done when:** an actual configured model can be evaluated from an image and question alone; missing credentials and provider errors are actionable; batch results persist and can be retrieved.

### 7. Build diagnostics from persisted results

Aggregate completed evaluation records by model, chart family, reasoning taxonomy, difficulty, and supported failure category. Define denominators and treatment of failed/time-out calls; exclude unscored calls from accuracy while reporting their counts. Include benchmark/run identifiers and timestamps so results are traceable. Export only public task information and scored outputs; never include private task matrices or answer keys in report responses.

**Done when:** metrics remain correct across restarts and can be independently checked from stored evaluation records.

### 8. Integrate the existing frontend with minimal changes

Keep the existing layout, pages, charts, and interaction patterns. Make only contract-driven updates:

- Update `src/api/client.js` and `src/api/factory.js` to call the versioned API and map the canonical response shapes.
- Update `src/constants.js` and generator controls to represent the six backend reasoning taxonomies and supported chart/difficulty options.
- Connect task lookup, answer submission, individual model execution, benchmark initiation/results, and diagnostics to backend responses. Preserve twin/pair UI only where the backend compatibility feature is enabled.
- Remove the production-facing `/debug` answer reveal flow. Show reference answers only after a backend-scored result when the product flow requires it.
- Make backend-mode failures visible rather than falling back to localStorage/demo calculations. Keep `VITE_USE_MOCK=true` available for offline demonstrations and label all simulated data clearly.
- Update existing result/analytics field mappings only where API response differences require it; do not redesign those pages.

**Done when:** generator → task display → manual/model evaluation → benchmark → results/diagnostics works end to end against the real backend, and mock mode still works independently.

### 9. Verify security, correctness, and full-stack operation

Expand `backend/tests/` with deterministic generator tests, taxonomy/chart compatibility tests, answer-checker tolerance and mutation tests, API schema/validation tests, persistence/restart tests, and security tests proving public routes never expose answers or arrays and `/debug` is unavailable when disabled. Use mocked provider HTTP responses for repeatable model-run tests; do not make test success depend on paid external APIs.

Run the backend pytest suite and frontend production build. Exercise the full browser-to-backend flow with real backend mode, check CORS and image URLs, restart the backend to verify persistence, and run a small configured live-model smoke test separately when credentials are available. Measure rendering latency and image size against the proposal's stated targets, reporting measured results rather than assuming them.

**Done when:** automated tests pass, frontend production assets build, the real-mode workflow is verified, and validation artifacts distinguish deterministic tests from optional live-provider evidence.

### 10. Package and document the submission

Add only the packaging needed for the promised one-command local/container run; reuse the current Python and Node manifests. Document setup, environment variables, safe handling of API keys, endpoint examples, test commands, limitations, and a walkthrough. Provide sample generated tasks and benchmark artifacts only from actual runs; identify any simulated or mocked samples prominently.

**Done when:** a clean environment can follow the documented setup, start the frontend and backend, generate and score tasks, inspect diagnostics, and run the automated test suite.

## Completion gates

1. **Isolation:** no public endpoint or provider request includes ground truth or raw task data.
2. **Reproducibility:** fixed seed and configuration produce the same task data and answer.
3. **Coverage:** six reasoning taxonomies, supported chart families, and three difficulty tiers have deterministic tests.
4. **Real integration:** the frontend in backend mode uses persisted backend results, not browser-side scoring fallbacks.
5. **Honest evidence:** provider failures, simulated results, unverified targets, and live benchmark evidence are clearly distinguished.
