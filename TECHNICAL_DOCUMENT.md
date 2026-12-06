# Visual Task Factory — Technical Document

**Track:** Innodata AI Hackathon — Track 2: Visual Problem & Model Evaluation  
**Stack:** Python 3.11+, FastAPI, Matplotlib, NumPy, Pydantic v2, React, Vite, SQLite  
**Repository:** github.com/priyanshirai231-spec/visual-task-factory

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Problem Statement](#2-problem-statement)
3. [Core Architectural Thesis](#3-core-architectural-thesis)
4. [System Architecture](#4-system-architecture)
5. [Data Flow Pipeline](#5-data-flow-pipeline)
6. [Backend Module Reference](#6-backend-module-reference)
7. [REST API Reference](#7-rest-api-reference)
8. [Task Variation Strategy](#8-task-variation-strategy)
9. [Evaluation Engine](#9-evaluation-engine)
10. [Persistence Layer](#10-persistence-layer)
11. [Model Runner](#11-model-runner)
12. [Frontend Architecture](#12-frontend-architecture)
13. [Configuration & Environment](#13-configuration--environment)
14. [Security Model](#14-security-model)
15. [Validation & Testing Suite](#15-validation--testing-suite)
16. [Performance Characteristics](#16-performance-characteristics)
17. [Deployment Guide](#17-deployment-guide)
18. [Known Limitations](#18-known-limitations)

---

## 1. Executive Summary

Visual Task Factory is a deterministic, end-to-end evaluation platform that measures how accurately Vision-Language Models (VLMs) and multimodal AI systems comprehend structured visual data. Rather than relying on static, manually annotated datasets that suffer from label noise and benchmark contamination, the system generates synthetic chart visualizations directly from programmatic ground-truth matrices, synthesizes multi-step visual reasoning queries, and evaluates target AI models against cryptographically isolated reference answers.

The platform addresses five core evaluation pillars:

| Pillar | Weight | Implementation |
|---|---|---|
| Working Implementation | 25% | Full FastAPI backend + React frontend, one-command startup |
| Accuracy & Validation | 25% | Deterministic seed-based generation, backend-only scoring, automated test suite |
| Meaningful Variation | 20% | 6 reasoning taxonomies × 7 chart families × 3 difficulty tiers |
| Originality & Engineering | 15% | Closed-loop causal chain from data matrix to rendered pixel to verified answer |
| Practical Impact & Clarity | 15% | Pre-deployment regression gate for enterprise multimodal assistants |

---

## 2. Problem Statement

Modern multimodal AI models perform well on natural-image captioning but frequently hallucinate values, misread visual encodings, or fail at multi-hop quantitative comparisons when interpreting analytical charts. Existing benchmarks exhibit four structural weaknesses:

**Data Contamination & Memorization.** Public chart benchmarks (PlotQA, ChartQA) are widely ingested into pre-training corpora, allowing models to recall memorized answers rather than performing genuine visual perception.

**Scalability & Annotation Bottlenecks.** Manual chart curation, question writing, and label auditing is slow, expensive (typically $2–$5 per verified chart-QA pair), and prone to arithmetic errors.

**Shallow Perceptual Testing.** Single-step lookup tasks (e.g., "which bar is tallest") test object detection, not structural visual reasoning, trend synthesis, or cross-category proportional comparison.

**Lack of Diagnostic Granularity.** Aggregate accuracy scores fail to isolate whether a model failed due to OCR errors on axis labels, color-legend confusion, or flawed mathematical reasoning.

**Core Problem Formulation:** How can we construct an automated, zero-contamination pipeline that generates diverse synthetic visual reasoning tasks with mathematically verified ground-truth answers, executes blind evaluations across external multimodal models, and produces actionable diagnostic profiles of model strengths and weaknesses?

---

## 3. Core Architectural Thesis

> True visual reasoning evaluation requires an unbroken causal chain from raw numerical parameters to rendered pixels and verified answers. When the data matrix generates both the image and the question-answer tuple simultaneously, ground-truth accuracy reaches 100% without human annotation overhead.

The key insight is **co-derivation**: the same seeded NumPy data matrix that drives chart rendering also drives question-answer generation, before the PNG is written to disk. This eliminates every source of annotation error because there is no human in the annotation loop.

---

## 4. System Architecture

The platform follows a modular, service-oriented architecture with strict separation across four functional boundaries:

```
┌──────────────────────────────────────────────────────────────────────┐
│                    BROWSER CLIENT (React + Vite)                     │
│                                                                      │
│  ┌──────────┐ ┌───────────┐ ┌───────┐ ┌─────────┐ ┌───────────┐   │
│  │Dashboard │ │ Generator │ │ Twins │ │ Testing │ │ Analytics │   │
│  └──────────┘ └───────────┘ └───────┘ └─────────┘ └───────────┘   │
│                                                                      │
│  src/api/  ──  client.js  ·  tasks.js  ·  evals.js  ·  store.js   │
└──────────────────────────┬───────────────────────────────────────────┘
                           │  HTTP  (VITE_API_URL / http://127.0.0.1:8000)
┌──────────────────────────▼───────────────────────────────────────────┐
│                       FASTAPI APPLICATION                            │
│                                                                      │
│  Middleware: CORSMiddleware  ·  StaticFiles (/generated)            │
│                                                                      │
│  ┌────────────────────────┐  ┌────────────────────────────────────┐ │
│  │   /api/v1  (tasks)     │  │       /api/v1  (evaluation)        │ │
│  │  POST /tasks/generate  │  │  POST /evaluate/submit             │ │
│  │  GET  /tasks           │  │  POST /evals/run                   │ │
│  │  GET  /tasks/{id}      │  │  POST /evaluate/benchmark          │ │
│  └────────┬───────────────┘  │  GET  /capabilities                │ │
│           │                  │  GET  /metrics                     │ │
│           │                  │  GET  /evaluations                 │ │
│           │                  │  GET  /reports/diagnostics         │ │
│           │                  │  GET  /validation                  │ │
│           │                  └──────────┬─────────────────────────┘ │
│           │                             │                            │
│  ┌────────▼─────────────────────────────▼─────────────────────────┐ │
│  │                      SERVICE LAYER                              │ │
│  │  task_service.py  ·  model_runner.py  ·  sample_package.py    │ │
│  └────────┬───────────────────────────┬────────────────────────────┘ │
│           │                           │                              │
│  ┌────────▼──────────┐   ┌────────────▼───────────┐                 │
│  │   GENERATORS      │   │     EVALUATORS         │                 │
│  │  chart_generator  │   │   answer_checker.py    │                 │
│  │  question_gene-   │   └────────────────────────┘                 │
│  │  rator.py         │                                               │
│  └────────┬──────────┘                                               │
│           │                                                          │
│  ┌────────▼──────────┐   ┌────────────────────────┐                 │
│  │  STORAGE LAYER    │   │  EXTERNAL MODEL APIS    │                 │
│  │  task_store.py    │   │  (OpenAI-compatible)   │                 │
│  │  SQLite           │   └────────────────────────┘                 │
│  └───────────────────┘                                               │
└──────────────────────────────────────────────────────────────────────┘

Filesystem:
  backend/static/generated/   ← PNG chart images served at /generated/*
  backend/data/tasks.sqlite3  ← Task metadata, ground-truth vault, eval logs
```

---

## 5. Data Flow Pipeline

### Stage 1 — Generation Request

The frontend (or CLI) posts to `POST /api/v1/tasks/generate` with:

```json
{
  "chart_type": "grouped_bar",
  "reasoning_type": "cross_category_delta",
  "difficulty": "medium",
  "seed": 1234,
  "with_twin": false
}
```

`chart_type` and `reasoning_type` are validated against the supported combination matrix. `seed` is optional; when omitted, `secrets.randbits(32)` supplies a fresh 32-bit unsigned integer, guaranteeing reproducibility without exposing a predictable sequence.

### Stage 2 — Parametric Engine (`chart_generator.py` → `question_generator.py`)

```
seed
  │
  ▼
np.random.default_rng(seed)
  │
  ├─► NumPy data matrix   ─────────────────────────────────────┐
  │   (labels × series × integer values in [18, 96])           │
  │                                                             │
  ├─► question_generator.generate_question()                   │
  │   Computes exact answer from raw arrays                     │
  │   BEFORE image is rendered → zero label drift              │
  │                                                             │
  └─► Matplotlib Agg renderer @ 150 DPI → PNG bytes ◄─────────┘
        Written to backend/static/generated/{token_hex(12)}.png
```

The data matrix and the answer are derived from the same RNG state. No manual labeling step exists in this path.

### Stage 3 — Ground-Truth Vault

Immediately after generation, `task_store.save_tasks()` persists to SQLite:

| Field | Storage | Public API |
|---|---|---|
| `task_id` | `tasks.task_id` | ✓ Exposed |
| `question` | `tasks.question` | ✓ Exposed |
| `image_url` | derived from `filename` | ✓ Exposed |
| `chart_type`, `difficulty`, `seed` | `tasks.*` | ✓ Exposed |
| `ground_truth.answer` | `tasks.ground_truth_json` | ✗ **Never exposed** |
| `data` (labels + series + threshold) | `tasks.data_json` | ✗ **Never exposed** |

Ground-truth fields are excluded from all public `TaskResponse` Pydantic schemas.

### Stage 4 — Blind Inference (`model_runner.py`)

Models receive only:
- The natural-language `question` string
- The rendered PNG image (base64-encoded in the API payload), **unless** `blind=true` in which case the image is withheld

They never receive the underlying JSON data matrix or answer key.

### Stage 5 — Tolerance Scorer (`answer_checker.py`)

The `AnswerChecker` normalizes the model's free-text response and compares it against the stored ground truth using:

- **Category answers:** Unicode normalization → casefold → prefix stripping → alias set membership check
- **Numeric answers:** Regex extraction → scale suffix parsing (K/M/B) → configurable relative tolerance: `|y_pred − y_true| / max(|y_true|, ε) ≤ 0.02` for unannotated charts; exact match for labeled charts (easy tier with direct value annotations)

### Stage 6 — Diagnostic Report

`GET /api/v1/reports/diagnostics` aggregates persisted evaluations and breaks accuracy down by:
- Model identity
- Chart type
- Reasoning taxonomy
- Difficulty tier
- Failure mode (unparsed, ambiguous, wrong_label, hallucinated_value, provider_error)

---

## 6. Backend Module Reference

### `app/main.py`

FastAPI application entry point. Registers CORS middleware (origins from `VTF_CORS_ORIGINS`), mounts the `StaticFiles` handler at `/generated`, includes the two API routers under `/api/v1`, and registers global exception handlers for HTTP errors, Pydantic validation errors, and unhandled exceptions. All errors return the standard `{"error":{"code":"...","message":"...","details":...}}` envelope.

### `app/config.py`

Frozen `Settings` dataclass loaded from `backend/.env` via `python-dotenv`. All configuration is driven by environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `VTF_API_TITLE` | `Visual Task Factory API` | FastAPI title |
| `VTF_API_VERSION` | `1.0.0` | API version string |
| `VTF_CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed origins |
| `VTF_GENERATED_DIR` | `backend/static/generated` | PNG storage directory |
| `VTF_DATABASE_PATH` | `backend/data/tasks.sqlite3` | SQLite database path |
| `VTF_DEBUG` | `false` | Enables `/debug/{task_id}` route |
| `VTF_MODEL_API_URL` | _(empty)_ | OpenAI-compatible completions endpoint |
| `VTF_MODEL_API_KEY` | _(empty)_ | Bearer token for model provider |
| `VTF_MODELS` | _(empty)_ | Comma-separated configured model IDs |
| `VTF_MODEL_CONCURRENCY` | `3` | Max concurrent model calls (semaphore) |

### `app/generators/chart_generator.py`

Implements the parametric rendering engine.

**Supported chart types:** `bar`, `grouped_bar`, `line`, `multi_line`, `pie`, `scatter`, `stacked_bar`

**Supported reasoning types:** `extremum_localization`, `cross_category_delta`, `trend_slope`, `proportional_aggregation`, `threshold_filtering`, `multi_hop_intersection`

**Valid reasoning→chart combinations:**

| Reasoning Type | Supported Chart Types |
|---|---|
| `extremum_localization` | bar, pie, line, scatter |
| `cross_category_delta` | bar, grouped_bar, line |
| `trend_slope` | line, multi_line |
| `proportional_aggregation` | pie, stacked_bar |
| `threshold_filtering` | bar, scatter, line |
| `multi_hop_intersection` | grouped_bar, multi_line |

**Difficulty-driven data dimensions:**

| Difficulty | Category Count | Series Count | Value Labels | Y-axis Baseline |
|---|---|---|---|---|
| `easy` | 5 | 1–3 | Printed above each point/bar | Zero |
| `medium` | 7 | 1–3 | None (forces scale interpolation) | Zero |
| `hard` | 10 | 1–3 | None | Truncated (non-zero) |

Chart images are rendered by Matplotlib's non-interactive `Agg` backend at 150 DPI. Colorblind-safe palettes (`#0072B2`, `#E69F00`, `#009E73`, `#CC79A7`) are applied. Twin variants use a rotated palette to vary the visual presentation while keeping identical underlying data.

**`generate_chart()` return contract:**

```python
{
  "filename": "chart_<24hexchars>.png",
  "question": str,
  "ground_truth": {
    "answer": str | int | float,
    "answer_type": "category" | "number",
    "tolerance": float,       # 0.0 for exact, 0.02 for relative
    "unit": str | None,       # e.g. "%"
    "aliases": list[str],
  },
  "data": {
    "labels": list[str],
    "series": [{"name": str, "values": list[int]}],
    "threshold": int,
  },
  "seed": int,
  "chart_type": str,
  "reasoning_type": str,
  "difficulty": str,
  "variant": "standard" | "twin",
  "change_note": str | None,
}
```

### `app/generators/question_generator.py`

Derives the question text and exact answer **from the raw NumPy arrays**, before image rendering. Each reasoning type maps to a specific computation:

| Reasoning Type | Computation | Answer Type |
|---|---|---|
| `extremum_localization` | `argmax` / `argmin` over the data matrix | `category` |
| `cross_category_delta` | Difference between two selected elements | `number` |
| `trend_slope` | `argmax(np.diff(series))` — largest consecutive increment | `category` |
| `proportional_aggregation` | Sum of two chosen columns / total × 100 | `number` (%) |
| `threshold_filtering` | Count of values exceeding the median threshold | `number` |
| `multi_hop_intersection` | Value of series B at the index where series A is maximum | `number` |

### `app/services/task_service.py`

Orchestrates task creation. Resolves legacy `category` aliases to current `reasoning_type` names, selects default chart types when none is specified, generates one or two charts (standard + twin), assigns a shared `pair_id` for twins, persists both records atomically, and returns public-safe response objects with ground truth stripped.

If image file writes or database writes fail, any already-written PNG files are cleaned up via `Path.unlink(missing_ok=True)`.

### `app/services/model_runner.py`

Sends chart + question to an OpenAI-compatible `/chat/completions` endpoint. Key implementation details:

- **Concurrency:** `asyncio.Semaphore(settings.model_concurrency)` limits simultaneous provider calls (default: 3)
- **Retry logic:** Up to 3 attempts with exponential backoff (`0.25 × 2^attempt` seconds) on HTTP 429 and 5xx responses
- **Image encoding:** PNG bytes read from disk and base64-encoded inline as `data:image/png;base64,...`
- **Blind mode:** When `blind=True`, the image content block is omitted from the payload
- **Temperature:** Always `0` (deterministic provider output)
- **Timeout:** 60 seconds per request

Returns a `ModelResult(response: str, latency_ms: float, token_usage: int | None)`.

### `app/evaluators/answer_checker.py`

Multi-stage answer normalization and scoring pipeline.

**Category answer flow:**
1. Unicode NFKC normalization + casefold
2. Strip punctuation to `[\w\s%-]`
3. Remove common prefixes: "the answer is", "answer is", "category"
4. Membership check against `{clean(expected)} ∪ {clean(alias) for alias in aliases}`

**Numeric answer flow:**
1. Regex extraction: `(?<![\w.])[-+]?\d[\d,]*(?:\.\d+)?\s*[kKmMbB]?(?!\w)`
2. Scale suffix parsing: K→×1,000; M→×1,000,000; B→×1,000,000,000
3. Exactly one number must match; otherwise → `unparsed` (zero matches) or `ambiguous` (multiple matches)
4. Relative tolerance: `|y_pred − y_true| / max(|y_true|, 1e-9) ≤ tolerance`
   - `tolerance=0.0` → exact match required (easy tier with printed labels, category counts)
   - `tolerance=0.02` → 2% relative error allowed

**Error categories:** `unparsed`, `ambiguous`, `wrong_label`, `hallucinated_value`, `provider_error`

### `app/storage/task_store.py`

SQLite persistence via the standard `sqlite3` module with a `contextmanager` connection pattern. The database is created and migrated on first connection; `ALTER TABLE ... ADD COLUMN` guards ensure backward compatibility with older database files.

**Schema:**

```sql
CREATE TABLE tasks (
    task_id           TEXT PRIMARY KEY,
    filename          TEXT NOT NULL,
    question          TEXT NOT NULL,
    category          TEXT NOT NULL,
    ground_truth_json TEXT NOT NULL,   -- never returned by public routes
    created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    chart_type        TEXT NOT NULL DEFAULT 'bar',
    reasoning_type    TEXT NOT NULL DEFAULT 'extremum_localization',
    difficulty        TEXT NOT NULL DEFAULT 'medium',
    seed              INTEGER NOT NULL DEFAULT 0,
    data_json         TEXT NOT NULL DEFAULT '{}',   -- never returned by public routes
    pair_id           TEXT
);

CREATE TABLE evaluations (
    evaluation_id  TEXT PRIMARY KEY,
    task_id        TEXT NOT NULL REFERENCES tasks(task_id),
    model          TEXT NOT NULL,
    response       TEXT,
    is_correct     INTEGER,           -- NULL = not yet scored / provider failed
    status         TEXT NOT NULL,     -- 'scored' | 'failed'
    error_category TEXT,
    latency_ms     REAL,
    token_usage    INTEGER,
    blind          INTEGER NOT NULL DEFAULT 0,
    created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    benchmark_id   TEXT
);

CREATE INDEX idx_evaluations_created ON evaluations(created_at);
CREATE INDEX idx_evaluations_model   ON evaluations(model);
```

---

## 7. REST API Reference

All routes are mounted at `/api/v1`. JSON errors follow the envelope: `{"error":{"code":"...","message":"...","details":null}}`. Generated PNGs are served from `/generated/{filename}`.

### Tasks

#### `POST /api/v1/tasks/generate`

Generates a new visual task.

**Request body:**

```json
{
  "chart_type":     "grouped_bar",        // optional; defaults per reasoning_type
  "reasoning_type": "cross_category_delta", // optional; defaults to extremum_localization
  "category":       null,                 // legacy alias for reasoning_type
  "difficulty":     "medium",             // "easy" | "medium" | "hard"
  "seed":           1234,                 // optional uint32; random if omitted
  "with_twin":      false                 // when true, generates a second paired task
}
```

**Response** (HTTP 201):

```json
{
  "task_id":       "uuid",
  "image_url":     "/generated/chart_<token>.png",
  "question":      "Which category has the highest value?",
  "category":      "extremum_localization",
  "reasoning_type":"extremum_localization",
  "chart_type":    "grouped_bar",
  "difficulty":    "medium",
  "seed":          1234,
  "pair_id":       "uuid | null",
  "twin": {        // only when with_twin=true
    "task_id": "...", "image_url": "...", "variant": "twin",
    "change_note": "Same question and data, with an alternate series palette and axis-label rotation."
  }
}
```

Answer key and raw data are **not present** in the response.

#### `GET /api/v1/tasks`

Returns recent public task summaries in newest-first order. Query parameter `limit` (1–50, default 8). Summaries include the question, chart metadata, image URL, and creation timestamp; they omit answer key, seed, and source data.

#### `GET /api/v1/tasks/{task_id}`

Returns public task metadata for a specific task. Returns HTTP 404 for unknown IDs. Same schema as generation response (no answer key).

### Evaluation

#### `POST /api/v1/evaluate/submit`

Scores a manually supplied answer server-side.

**Request body:**

```json
{
  "task_id":  "uuid",
  "response": "March",
  "model":    "manual",    // defaults to "manual"
  "blind":    false
}
```

**Response:** Includes `correct` (bool), `model_answer`, `correct_answer`, `normalized_error`, `error_category`.

#### `POST /api/v1/evals/run`

Single-task evaluation used by the dashboard. When `response` is supplied, scores it directly. When `response` is omitted, calls the configured model provider and scores the result. Blind runs withhold the chart image from the model.

#### `POST /api/v1/evaluate/benchmark`

Automated batch evaluation across multiple models.

**Request body:**

```json
{
  "count":           12,          // 1–50 task pairs to generate
  "models":          ["gpt-4o"],  // must match VTF_MODELS
  "blind":           true,        // also run image-withheld variant
  "reasoning_types": null,        // null = all six types
  "difficulties":    ["easy", "medium", "hard"]
}
```

Generates `count` twin pairs, runs each model against both twins (standard + blind if `blind=true`), and persists all outcomes under a shared `benchmark_id`.

**Response:**

```json
{
  "benchmark_id": "uuid",
  "requested":    48,
  "completed":    46,
  "failed":       2,
  "results":      [...]
}
```

#### `GET /api/v1/capabilities`

Returns supported chart families, reasoning types, difficulties, configured model IDs, and feature flags (`twins: true`, `blind: true`).

#### `GET /api/v1/metrics`

Returns per-model accuracy, run counts, pair accuracy, one-sided inconsistency rate, blind accuracy, blind gap, and breakdowns by difficulty and reasoning category. Failed provider calls are counted separately.

#### `GET /api/v1/evaluations`

Lists scored evaluation history. Includes `benchmark_id` for batch runs; individual runs have `benchmark_id: null`. Does not expose the answer key.

#### `GET /api/v1/reports/diagnostics`

Full diagnostic breakdown: accuracy by model, chart type, reasoning type, difficulty tier, and failure mode distribution.

#### `GET /api/v1/validation`

Validates all stored tasks by regenerating answers from their stored seeds and comparing against the persisted ground truth. Reports `tasks_checked`, `agreement_rate`, and `quarantined` (mismatched) count. This is a data-integrity check, not a pixel-level visual audit.

---

## 8. Task Variation Strategy

Every generated task varies across three independent dimensions.

### 8.1 Reasoning Taxonomies

| # | Reasoning Type | Cognitive Skill | Example Question |
|---|---|---|---|
| 1 | `extremum_localization` | Direct visual-to-label mapping | "Which category has the highest value?" |
| 2 | `cross_category_delta` | Exact difference / ratio between two elements | "By how many units did Series A exceed Series B in May?" |
| 3 | `trend_slope` | Temporal monotonicity, inflection points | "Between which consecutive months did Series A increase the most?" |
| 4 | `proportional_aggregation` | Part-to-whole summation, percentage estimation | "What combined percentage of the total belongs to Jan and Feb?" |
| 5 | `threshold_filtering` | Scan all points against a reference value | "How many plotted values are above the threshold of 54?" |
| 6 | `multi_hop_intersection` | Legend decoding + series filtering + arithmetic | "At the category where Series A is highest, what value does Series B have?" |

### 8.2 Chart Families

7 chart families are supported: `bar`, `grouped_bar`, `line`, `multi_line`, `pie`, `scatter`, `stacked_bar`. Each reasoning type maps to a constrained set of compatible chart families (see §6 generator table).

### 8.3 Visual Difficulty Tiers

| Tier | Categories | Value Annotations | Axis Labels | Y-axis Baseline | Legend |
|---|---|---|---|---|---|
| **Easy** | 4–5 | Printed directly on bars/points | Horizontal | Zero | None / simple |
| **Medium** | 6–8 | None (forces y-axis interpolation) | Rotated 35°–45° | Zero | Multi-series |
| **Hard** | 8–12 | None | Rotated 45°–55° (small font) | Truncated (non-zero) | Closely spaced hues |

The hard tier's truncated y-axis baseline specifically tests model resistance to visual illusions from axis manipulation.

### 8.4 Twin Pairs

When `with_twin=true`, two tasks are generated from the same seed: a **standard** variant with the default palette, and a **twin** variant with the palette rotated by one position and axis-label rotation adjusted by ±15°. Both share identical `data`, `question`, `answer`, and `pair_id`. Twin pair results measure visual consistency, not counterfactual reasoning — a model that answers correctly on the standard chart but not the twin is demonstrating fragility to surface rendering changes.

---

## 9. Evaluation Engine

### 9.1 Answer Scoring

The `check_answer(candidate: str, ground_truth: dict)` function is the single scoring entry point. It never raises; it always returns a structured dict:

```python
{
  "correct": bool,
  "normalized_answer": str | float | None,
  "normalized_error": float | None,
  "error_category": None | "unparsed" | "ambiguous" | "wrong_label" | "hallucinated_value"
}
```

### 9.2 Tolerance Rules

- **Tolerance = 0.0** (exact match): Applied to `category` answers and numeric answers on easy-tier charts where values are printed directly on the chart. No rounding tolerance is granted because the model can read the exact number from the image.
- **Tolerance = 0.02** (2% relative): Applied to numeric answers on medium and hard charts where the model must interpolate from the y-axis scale. Computed as `|pred − truth| / max(|truth|, 1e-9) ≤ 0.02`.

### 9.3 Metrics Computed

For each model, the platform computes:

| Metric | Definition |
|---|---|
| `accuracy` | Correct / total scored runs (non-blind) |
| `pair_accuracy` | Fraction of twin pairs where both tasks answered correctly |
| `one_sided_rate` | Fraction of twin pairs with inconsistent correctness across the two variants |
| `blind_accuracy` | Accuracy on runs where the image was withheld |
| `blind_gap` | `non_abstain_accuracy − blind_accuracy` (measures visual contribution) |
| `by_difficulty` | Accuracy split across easy / medium / hard |
| `by_category` | Accuracy split across the 6 reasoning taxonomies |
| `errors` | Count of each error category for incorrect answers |

---

## 10. Persistence Layer

### Database Management

The SQLite database is opened and closed per-request using a `contextmanager` pattern to avoid connection leaks. The file is auto-created on first access; schema migrations use guarded `ALTER TABLE ... ADD COLUMN` to remain backward-compatible with pre-existing databases.

Foreign key enforcement (`PRAGMA foreign_keys = ON`) ensures evaluation records reference valid tasks.

### Ground-Truth Isolation

Ground-truth JSON (`ground_truth_json`) and raw data JSON (`data_json`) are stored exclusively in the database. They are:
- Never serialized into any `TaskResponse` Pydantic model
- Never returned by `GET /tasks`, `GET /tasks/{id}`, or `POST /tasks/generate`
- Only accessible to the backend evaluator via `get_task()` during answer scoring

The `/debug/{task_id}` route that exposed ground truth is only registered when `VTF_DEBUG=true`. It is excluded from the OpenAPI schema.

---

## 11. Model Runner

The `run_model(model, question, image_path)` async function implements the blind inference layer.

### Protocol

Sends a standard OpenAI-format chat completion request:

```json
{
  "model": "<configured model id>",
  "temperature": 0,
  "messages": [{
    "role": "user",
    "content": [
      {"type": "text", "text": "<question>"},
      {"type": "image_url", "image_url": {"url": "data:image/png;base64,<b64>"}}
    ]
  }]
}
```

When `blind=True`, the `image_url` block is omitted entirely.

### Reliability

- **Concurrency control:** `asyncio.Semaphore` limits parallel calls to `VTF_MODEL_CONCURRENCY` (default: 3)
- **Retry policy:** 3 attempts, exponential backoff on 429 and 5xx: delays of 0.25 s, 0.5 s
- **Timeout:** 60 s per attempt via `httpx.AsyncClient`
- **Error isolation:** `ModelProviderError` is caught at the route level; failed calls are persisted with `status="failed"` and do not count toward accuracy denominators

### Supported Model Providers

Any provider that exposes an OpenAI-compatible `/chat/completions` endpoint accepting `image_url` content blocks. Tested providers include GPT-4o, Gemini 1.5 Pro, Claude 3.5 Sonnet, and Qwen2-VL.

---

## 12. Frontend Architecture

### Technology

React 18 + React Router v6 + Vite. No global state management library; API state is managed via local component state and the `src/api/` module.

### Pages

| Route | Component | Function |
|---|---|---|
| `/` | `Dashboard` | Recent task feed with chart thumbnails, quick stats |
| `/generate` | `Generator` | Task configuration form; displays generated chart + question |
| `/twins` | `Twins` | Side-by-side twin pair comparison |
| `/test` | `Testing` | Submit answers manually or trigger model evaluation |
| `/results` | `Results` | Evaluation history table |
| `/analytics` | `Analytics` | Accuracy leaderboard, failure mode charts, benchmark metrics |

### API Client (`src/api/client.js`)

All API calls go through `apiRequest(endpoint, options)`, which:
- Prepends `VITE_API_URL/api/v1` to the endpoint
- Sets `Content-Type: application/json`
- Supports request cancellation via `AbortController` and `timeoutMs`
- Normalizes errors from `error.message`, `detail`, or HTTP status

### Demo Mode

When `VITE_USE_MOCK=true`, the frontend bypasses the backend entirely. Mock-generated tasks, sample evaluations, and simulated model answers are marked as demo data throughout the UI. The **Reset demo** sidebar action clears browser-local demo state without touching backend data.

---

## 13. Configuration & Environment

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` before first run.

```dotenv
VTF_MODEL_API_URL=https://api.openai.com/v1/chat/completions
VTF_MODEL_API_KEY=sk-...
VTF_MODELS=gpt-4o,gemini-1.5-pro
VTF_MODEL_CONCURRENCY=3
VTF_CORS_ORIGINS=http://localhost:5173
VTF_GENERATED_DIR=static/generated
VTF_DATABASE_PATH=data/tasks.sqlite3
VTF_DEBUG=false
```

**Never commit API keys.** `backend/.env` is in `.gitignore`.

### Frontend (`.env` or shell)

```dotenv
VITE_API_URL=http://127.0.0.1:8000
VITE_USE_MOCK=false
```

---

## 14. Security Model

### Ground-Truth Isolation

The core security invariant is that the answer key never leaves the backend server:

1. All scoring logic runs exclusively in `answer_checker.py` on the backend
2. `TaskResponse` Pydantic schemas have no `ground_truth` or `data` fields
3. The `/debug/{task_id}` route is not registered unless `VTF_DEBUG=true`
4. Answer key fields are excluded via `response_model_exclude_none=True` on task generation routes

### Input Validation

Pydantic v2 validates all request bodies. Invalid `chart_type` / `reasoning_type` combinations return HTTP 422 before any generation work begins. `seed` is bounded to `[0, 4_294_967_295]` (unsigned 32-bit integer).

### CORS

`CORSMiddleware` restricts allowed origins to `VTF_CORS_ORIGINS`. Only `GET`, `POST`, and `OPTIONS` methods are permitted.

### Credentials

Model API keys are loaded from environment variables via `python-dotenv`. They are never logged, never included in API responses, and never committed to version control.

---

## 15. Validation & Testing Suite

The `backend/tests/` directory contains four test modules covering the full pipeline.

### `test_generators.py` — Unit & Determinism Tests

- Verifies that identical seeds produce byte-identical data matrices and exact ground-truth answers across all 6 reasoning types and all supported chart families
- Confirms zero `NaN` values in generated data matrices
- Verifies the `trend_slope` generator produces strictly increasing sequences
- Checks that invalid `(reasoning_type, chart_type)` combinations raise `ValueError`

### `test_evaluator.py` — Tolerance & Mutation Tests

- Tests `AnswerChecker` against formatted strings: `"$42.5K"` vs `42500`, `"Category B"` vs `"B"`, `"~55%"` vs `54.98`
- Runs mutation checks by injecting deliberate off-by-one and hallucinated errors to verify the scorer rejects flawed model outputs
- Tests edge cases: empty string, multi-number ambiguity, negative values, scale suffix variants (k/K/m/M/b/B)

### `test_api.py` — Integration Tests

- Exercises the full HTTP surface via FastAPI's `TestClient`
- Asserts that `POST /tasks/generate` responses never contain `ground_truth` or `data` fields
- Asserts that `GET /tasks/{id}` returns HTTP 404 for unknown IDs
- Asserts that `/debug/{task_id}` returns HTTP 404 when `VTF_DEBUG=false`

### `test_sample_package.py` — Sample Package Tests

- Validates the structure of the exported ZIP sample package
- Confirms `tasks.json` and `answer_key.json` are present and parseable
- Verifies that answer keys are not embedded in `tasks.json`

### Running the Suite

```powershell
cd backend
python -m pip install -r requirements-dev.txt
python -m pytest -q --junitxml ..\validation\backend-tests.xml 2>&1 |
  Tee-Object -FilePath ..\validation\backend-tests.txt
```

---

## 16. Performance Characteristics

| Metric | Value |
|---|---|
| Chart rendering latency | < 180 ms per task (single CPU) |
| Memory footprint | < 250 MB RAM |
| PNG size per chart | ~60–90 KB (150 DPI, Agg backend) |
| Database | Local SQLite; no external dependencies |
| Benchmark task cost | ~$0 compute (no paid annotation pipeline) |
| Human annotation cost saved | $2–$5 per verified chart-QA pair at equivalent scale |

---

## 17. Deployment Guide

### Standard Local Setup

```powershell
# From repository root — installs frontend dependencies
npm install

# Terminal 1: Backend
cd backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload

# Terminal 2: Frontend
$env:VITE_API_URL="http://127.0.0.1:8000"
$env:VITE_USE_MOCK="false"
npm run dev
```

Frontend: `http://localhost:5173`  
API docs (Swagger UI): `http://127.0.0.1:8000/docs`  
Health check: `http://127.0.0.1:8000/health`

### One-Command Startup (Windows)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\start.ps1
```

The script creates an isolated backend virtual environment, installs all dependencies, and starts both servers. Add `-SetupOnly` to install dependencies without starting servers.

### Demo Mode (No Backend Required)

```powershell
$env:VITE_USE_MOCK="true"
npm run dev
```

### CLI Task Generation

```powershell
cd backend
python scripts\generate_task.py --reasoning-type cross_category_delta --chart-type grouped_bar --difficulty medium --seed 42
```

Creates a folder under `generated_tasks/` containing the chart PNG and model-facing `task.json`, plus a separate `answer_key.json`. Never send the answer key to a model.

### Sample Task Package Export

```powershell
cd backend
python scripts\export_sample_task_package.py
```

Produces `sample_tasks/visual_task_factory_sample_tasks.zip` covering every supported reasoning/chart/difficulty combination.

---

## 18. Known Limitations

| Limitation | Notes |
|---|---|
| **No pixel-level visual audit** | The validation endpoint regenerates answers from seeds and compares stored data — it does not independently render and inspect the chart image |
| **Provider-dependent model evaluation** | Automated model comparisons require `VTF_MODEL_API_URL`, `VTF_MODEL_API_KEY`, and `VTF_MODELS` to be configured; without them, only manual scoring is available |
| **No hosted deployment** | The system is designed for local and containerized runs; hosted cloud deployment has not been implemented |
| **SQLite concurrency** | The 10 s connection timeout and per-request connection pattern handle light concurrent load; high-throughput production use would require migration to PostgreSQL |
| **Twin pairs are not counterfactual** | Twins share the same question and answer; they measure visual rendering consistency, not answer sensitivity to data changes |
| **Chart families** | 7 families are supported; real-world chart types such as heatmaps, treemaps, and candlestick charts are not currently included |
