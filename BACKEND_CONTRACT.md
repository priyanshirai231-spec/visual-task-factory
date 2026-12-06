# Backend API contract

The canonical REST API is mounted at `/api/v1`. JSON errors use
`{"error":{"code":"...","message":"...","details":null}}`. The generated PNGs
are served from `/generated/{filename}`.

## Tasks

### `POST /api/v1/tasks/generate`

Request fields:

```json
{
  "chart_type": "grouped_bar",
  "reasoning_type": "cross_category_delta",
  "difficulty": "medium",
  "seed": 1234
}
```

`chart_type` and `reasoning_type` are validated against the supported combinations;
`difficulty` is `easy`, `medium`, or `hard`. `seed` is optional and bounded to an
unsigned 32-bit integer. The older `category` request property is accepted as an
alias for the reasoning type.

The response contains `task_id`, `image_url`, `question`, `category`,
`reasoning_type`, `chart_type`, `difficulty`, `seed`, and optional `pair_id`.
It does not contain the answer key or raw chart data.
Set `with_twin` to return a second task under `twin`. The two tasks share the
same underlying data, question, answer key, and `pair_id`; the twin image uses
an alternate series palette and axis-label rotation, disclosed by its `variant`
and `change_note` fields. Both task records are persisted together.

### `GET /api/v1/tasks`

Returns recent public task summaries in newest-first order. The optional `limit`
query parameter ranges from 1 to 50 and defaults to 8. Summaries include the
question, chart metadata, image URL, and creation timestamp; they omit the answer
key, seed, and source data.

### `GET /api/v1/tasks/{task_id}`

Returns the same public task metadata as generation. Unknown task IDs return 404.
Neither this route nor generation exposes expected answers or the source matrix.

## Evaluation

### `POST /api/v1/evaluate/submit`

Accepts `task_id`, `response`, and optional `model` (defaults to `manual`) and
`blind`. Scores the candidate on the backend. The response includes correctness,
the submitted answer, normalized error, and the reference answer after scoring.

### `POST /api/v1/evals/run`

The single-task operation used by the dashboard. Send `task_id`, `model`, and
optional `blind`; include `response` to score a manually supplied answer instead
of calling a configured model. Blind model runs receive the question only, with
no chart image. Scored records are persisted.

### `POST /api/v1/evaluate/benchmark`

Accepts a bounded `count` (1–50 pairs), configured `models`, optional
`reasoning_types`, `difficulties`, and a `blind` flag. Each configured model is
evaluated on both members of every generated pair, with an additional
image-withheld run when blind evaluation is enabled. Provider failures are
reported per run and do not count as scored answers. The response includes a
`benchmark_id` shared by all persisted outcomes from that benchmark.

### `GET /api/v1/capabilities`

Returns supported chart families, reasoning types, difficulties, configured model
IDs, and whether twins and blind evaluation are available. Model IDs are read from
`VTF_MODELS`; the provider URL and key are `VTF_MODEL_API_URL` and
`VTF_MODEL_API_KEY`. The provider URL must be an OpenAI-compatible chat-completions
endpoint. Leave these settings empty to use manual scoring only.

### `GET /api/v1/metrics` and `GET /api/v1/reports/diagnostics`

Return persisted model accuracy, run counts, difficulty/category breakdowns, and
supported failure categories. Diagnostics additionally break down results by
chart type and reasoning type. Failed provider calls are counted separately from
scored runs.

### `GET /api/v1/evaluations` and `GET /api/v1/validation`

Evaluation history contains scored outputs but not the private answer key.
Each history row includes its `benchmark_id` when it came from a benchmark;
individual runs have no benchmark ID. Validation reports deterministic answer
regeneration from stored seeds; it is not an independent pixel-level chart audit.

## Security and configuration

Ground truth and raw data remain in the SQLite database. `/debug/{task_id}` is not
registered unless `VTF_DEBUG=true`; keep it disabled outside local development.
Configure `VTF_CORS_ORIGINS`, `VTF_DATABASE_PATH`, and `VTF_GENERATED_DIR` for the
deployment. Never commit model credentials or include them in logs or responses.

The real provider integration is optional. Tests should use mocked provider calls;
benchmark artifacts must distinguish actual model results from demo-mode
simulations.
