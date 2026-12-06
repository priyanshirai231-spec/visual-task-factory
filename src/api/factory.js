// Product logic for the Visual Task Factory frontend: twin pairs, automated model runs, blind tests,
// metrics and validation. Talks to the versioned backend API, or to the in-browser
// demo engine (factoryMock.js) when VITE_USE_MOCK=true.
import { API_URL, USE_MOCK, apiRequest } from './client.js';
import { clearHistory, loadHistory, saveEval, saveTask, setEvals } from './store.js';
import { CATEGORIES, MODELS } from '../constants.js';
import { checkAnswer, classifyError, makePair, runMutationTest, simulateModel, verifyTask } from './factoryMock.js';

const TASKS_KEY = 'vtf.tasks.v2';
const RUNS_KEY = 'vtf.runs.v2';
const TASK_CAP = 80;
const RUN_CAP = 3000;

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)) ?? []; } catch { return []; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or unavailable: carry on in memory */ }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- stored tasks and runs (newest first) ----------
function remember(task) {
  write(TASKS_KEY, [task, ...read(TASKS_KEY).filter((t) => t.id !== task.id)].slice(0, TASK_CAP));
  saveTask({ id: task.id, category: task.category, difficulty: task.difficulty, imageSrc: task.imageSrc, question: task.question, answer: task.answer ?? null });
}
export function getTask(id) { return read(TASKS_KEY).find((t) => t.id === id) ?? null; }
export function listTasks() {
  const mine = read(TASKS_KEY);
  if (USE_MOCK) return mine; // demo mode needs the full task (geometry) to simulate and score
  const ids = new Set(mine.map((t) => t.id));
  return [...mine, ...loadHistory().filter((t) => t.imageSrc && !ids.has(t.id))];
}
export function loadRuns() { return read(RUNS_KEY); }
function saveRun(run) { write(RUNS_KEY, [run, ...read(RUNS_KEY)].slice(0, RUN_CAP)); }
export function resetDemoData() {
  if (!USE_MOCK) return;
  write(RUNS_KEY, []);
  write(TASKS_KEY, []);
  clearHistory();
  setEvals([]);
  try { localStorage.removeItem(SEEDED_KEY); } catch { /* ignore */ }
}

// Demo mode only: the first time the app opens with no data, run a small simulated benchmark so every page
// (Dashboard, Results, Evaluation log) has something to show. Runs once per browser until the demo is reset.
const SEEDED_KEY = 'vtf.demo.seeded';
let seeding = null;
export function ensureDemoData() {
  if (!USE_MOCK) return Promise.resolve();
  let seeded = false;
  try { seeded = localStorage.getItem(SEEDED_KEY) === '1'; } catch { /* ignore */ }
  if (seeded || read(RUNS_KEY).length > 0) return Promise.resolve();
  if (!seeding) {
    seeding = runBenchmark({ pairs: 15, models: MODELS.map((m) => m.id), categories: CATEGORIES.map((c) => c.id), blind: true })
      .then(() => { try { localStorage.setItem(SEEDED_KEY, '1'); } catch { /* ignore */ } })
      .finally(() => { seeding = null; });
  }
  return seeding;
}

// ---------- capabilities ----------
let capsPromise = null;
async function loadCapabilities() {
  if (USE_MOCK) return { categories: CATEGORIES.map((c) => c.id), chartTypes: [], twins: true, blind: true, models: MODELS, legacy: false, source: 'demo' };
  const d = await apiRequest('/capabilities');
  return {
    categories: d.reasoning_types ?? d.categories ?? [], twins: Boolean(d.twins), blind: Boolean(d.blind),
    chartTypes: d.chart_types ?? [], models: d.models ?? [], legacy: false, source: 'backend',
  };
}
export function getCapabilities() {
  if (!capsPromise) capsPromise = loadCapabilities().catch((error) => {
    capsPromise = null;
    throw error;
  });
  return capsPromise;
}

// ---------- generation ----------
function imageSrc(d) {
  const raw = d.image_url || d.image_base64 || d.image || d.image_path;
  if (!raw) return null;
  if (/^(data:|https?:)/.test(raw)) return raw;
  if (raw.startsWith('/')) return `${API_URL}${raw}`;
  return `data:image/png;base64,${raw}`;
}
function normBoxes(d) {
  const w = d.image_width, h = d.image_height;
  return (d.evidence_boxes ?? []).map((b) => {
    const o = Array.isArray(b) ? { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] } : b;
    const px = w && h && [o.x, o.y, o.w, o.h].some((v) => v > 1);
    return { x: px ? o.x / w : o.x, y: px ? o.y / h : o.y, w: px ? o.w / w : o.w, h: px ? o.h / h : o.h, role: b.role ?? 'answer', label: b.label ?? '' };
  });
}
function backendTask(d, fallback, role, pairId) {
  return {
    id: d.task_id ?? d.id, pairId, role, category: d.category ?? fallback.category, difficulty: d.difficulty ?? fallback.difficulty,
    question: d.question ?? '', imageSrc: imageSrc(d), answer: null, answerType: d.answer_type ?? null,
    evidenceBoxes: normBoxes(d), certificate: d.certificate ?? null, verification: d.verification ?? null, changeNote: d.change_note ?? null, source: 'backend',
  };
}

export async function generatePair({ category = 'chart', chartType, difficulty = 'medium', seed, withTwin = true, fast = false } = {}) {
  let pair;
  if (USE_MOCK) {
    if (!fast) await sleep(200);
    pair = makePair({ category, difficulty, seed });
    if (!withTwin) pair = { ...pair, twin: null };
  } else {
    const d = await apiRequest('/tasks/generate', {
      method: 'POST',
      body: JSON.stringify({
        category, difficulty, seed, with_twin: withTwin,
        ...(chartType ? { chart_type: chartType } : {}),
      }),
    });
    const pairId = d.pair_id ?? `pair-${d.task_id}`;
    pair = { pairId, original: backendTask(d, { category, difficulty }, 'original', pairId), twin: d.twin ? backendTask(d.twin, { category, difficulty }, 'twin', pairId) : null };
  }
  remember(pair.original);
  if (pair.twin) remember(pair.twin);
  return pair;
}

// ---------- evaluation (scoring happens in the backend; in demo mode, in the demo engine) ----------
async function backendRun({ task, model, blind, response }) {
  return apiRequest('/evals/run', {
    method: 'POST', timeoutMs: 90000,
    body: JSON.stringify({ task_id: task.id, model: response ? 'manual' : model, blind, ...(response ? { response } : {}) }),
  });
}

function demoRun({ task, model, blind, response, priorAnswer }) {
  if (!task.meta) throw new Error('This task was made by an older version. Generate a new one.');
  let modelAnswer, latencyMs = null;
  if (response != null) modelAnswer = response;
  else ({ modelAnswer, latencyMs } = simulateModel({ task, model, blind, priorAnswer }));
  const correct = checkAnswer(task, modelAnswer);
  return { correct, model_answer: modelAnswer, correct_answer: task.answer, error_category: correct ? null : classifyError(task, modelAnswer), latency_ms: latencyMs, scored_by: 'demo-engine (simulated model)' };
}

function toRun(d, { task, model, blind }) {
  const correct = Boolean(d.correct ?? d.is_correct);
  const latencyMs = d.latency_ms ?? d.response_time_ms ?? null;
  return {
    id: `${task.id}|${model}|${blind ? 'blind' : 'normal'}|${Date.now()}`, taskId: task.id, pairId: task.pairId ?? null, role: task.role ?? null,
    model, blind, category: task.category, difficulty: task.difficulty, correct,
    modelAnswer: d.model_answer ?? d.response ?? null, correctAnswer: d.correct_answer ?? d.reference_answer ?? null,
    errorCategory: correct ? null : (d.error_category ?? null), latencyMs, responseTimeMs: latencyMs,
    scoredBy: d.scored_by ?? 'backend', createdAt: new Date().toISOString(),
  };
}

export async function runEvaluation({ task, model, blind = false, response, priorAnswer, fast = false }) {
  let raw;
  if (USE_MOCK) {
    if (!fast) await sleep(300);
    raw = demoRun({ task, model, blind, response, priorAnswer });
  } else {
    raw = await backendRun({ task, model, blind, response });
  }
  const run = toRun(raw, { task, model, blind });
  saveRun(run);
  if (!blind) {
    saveEval({ id: run.id, taskId: run.taskId, model, category: run.category, difficulty: run.difficulty, correct: run.correct, modelAnswer: run.modelAnswer, correctAnswer: run.correctAnswer, responseTimeMs: run.latencyMs, createdAt: run.createdAt });
  }
  return run;
}

export async function runPair({ pair, model, blind = false, fast = false }) {
  const original = await runEvaluation({ task: pair.original, model, blind, fast });
  const twin = pair.twin ? await runEvaluation({ task: pair.twin, model, blind, fast, priorAnswer: original.modelAnswer }) : null;
  return { original, twin };
}

// One-click benchmark: generate pairs across categories and difficulties, run every model on both twins,
// plus a blind run where it applies.
export async function runBenchmark({ pairs = 12, models, categories, difficulties = ['easy', 'medium', 'hard'], blind = true, onProgress }) {
  if (!USE_MOCK) {
    const total = pairs * 2 * models.length * (blind ? 2 : 1);
    onProgress?.({ done: 0, total });
    const result = await apiRequest('/evaluate/benchmark', {
      method: 'POST',
      timeoutMs: 300000,
      body: JSON.stringify({ count: pairs, models, blind, reasoning_types: categories, difficulties }),
    });
    onProgress?.({ done: result.requested, total: result.requested });
    return {
      pairs,
      benchmarkId: result.benchmark_id ?? null,
      errors: (result.results ?? [])
        .filter((run) => run.status === 'failed')
        .map((run) => `${run.model}: ${run.error}`)
        .slice(0, 5),
    };
  }
  const cats = categories?.length ? categories : ['chart'];
  const perPair = (m) => 2 * (1 + (blind ? 1 : 0)) * m;
  const total = pairs * perPair(models.length);
  let done = 0;
  const errors = [];
  const fast = USE_MOCK;
  for (let i = 0; i < pairs; i += 1) {
    const category = cats[i % cats.length];
    const difficulty = difficulties[(i + Math.floor(i / cats.length)) % difficulties.length];
    let pair;
    try {
      pair = await generatePair({ category, difficulty, fast });
    } catch (e) {
      errors.push(`Generating ${category}/${difficulty}: ${e.message}`);
      done += perPair(models.length);
      onProgress?.({ done, total });
      continue;
    }
    await Promise.all(models.map(async (model) => {
      for (const b of blind ? [false, true] : [false]) {
        const steps = pair.twin ? 2 : 1;
        if (b && category === 'abstain') { done += steps; continue; }
        try { await runPair({ pair, model, blind: b, fast }); } catch (e) { errors.push(`${model}${b ? ' (blind)' : ''}: ${e.message}`); }
        done += steps;
        onProgress?.({ done, total });
      }
    }));
  }
  onProgress?.({ done: total, total });
  return { pairs, benchmarkId: null, errors: [...new Set(errors)].slice(0, 5) };
}

// ---------- metrics ----------
const rate = (bools) => (bools.length ? bools.filter(Boolean).length / bools.length : null);

export function computeMetrics(allRuns) {
  const seen = new Map();
  for (const r of allRuns) { const k = `${r.taskId}|${r.model}|${r.blind}`; if (!seen.has(k)) seen.set(k, r); } // newest first
  const runs = [...seen.values()];
  const models = [...new Set(runs.map((r) => r.model))].map((model) => {
    const mine = runs.filter((r) => r.model === model);
    const normal = mine.filter((r) => !r.blind), blind = mine.filter((r) => r.blind);
    const byPair = {};
    normal.forEach((r) => { if (r.pairId) (byPair[r.pairId] ??= {})[r.role] = r; });
    const pairs = Object.values(byPair).filter((p) => p.original && p.twin);
    const nonAbstain = normal.filter((r) => r.category !== 'abstain');
    const accNA = rate(nonAbstain.map((r) => r.correct)), blindAcc = rate(blind.map((r) => r.correct));
    const errors = {};
    normal.filter((r) => !r.correct).forEach((r) => { const k = r.errorCategory ?? 'misread'; errors[k] = (errors[k] ?? 0) + 1; });
    const group = (key) => Object.fromEntries([...new Set(normal.map((r) => r[key]))].map((v) => [v, rate(normal.filter((r) => r[key] === v).map((r) => r.correct))]));
    return {
      model, n: normal.length, blindN: blind.length, pairs: pairs.length,
      accuracy: rate(normal.map((r) => r.correct)),
      pairAccuracy: pairs.length ? pairs.filter((p) => p.original.correct && p.twin.correct).length / pairs.length : null,
      oneSidedRate: pairs.length ? pairs.filter((p) => p.original.correct !== p.twin.correct).length / pairs.length : null,
      blindAccuracy: blindAcc, blindGap: accNA != null && blindAcc != null ? accNA - blindAcc : null,
      abstentionAccuracy: rate(normal.filter((r) => r.category === 'abstain').map((r) => r.correct)),
      byDifficulty: group('difficulty'), byCategory: group('category'), errors,
    };
  });
  return { models, totals: { runs: runs.length, pairs: new Set(runs.filter((r) => r.pairId).map((r) => r.pairId)).size } };
}

function fromBackendMetrics(d) {
  return {
    models: (d.models ?? []).map((m) => ({
      model: m.model, n: m.n ?? 0, blindN: m.blind_n ?? 0, pairs: m.pairs ?? 0, accuracy: m.accuracy ?? null,
      pairAccuracy: m.pair_accuracy ?? null, oneSidedRate: m.one_sided_rate ?? null, blindAccuracy: m.blind_accuracy ?? null,
      blindGap: m.blind_gap ?? null, abstentionAccuracy: m.abstention_accuracy ?? null,
      byDifficulty: m.by_difficulty ?? {}, byCategory: m.by_category ?? {}, errors: m.errors ?? {},
    })),
    totals: { runs: d.totals?.runs ?? 0, pairs: d.totals?.pairs ?? 0 },
  };
}

export async function getMetrics() {
  await ensureDemoData();
  if (!USE_MOCK) {
    return { ...fromBackendMetrics(await apiRequest('/metrics')), source: 'backend' };
  }
  return { ...computeMetrics(loadRuns()), source: USE_MOCK ? 'demo' : 'local' };
}

export async function getValidation() {
  await ensureDemoData();
  if (!USE_MOCK) {
    const d = await apiRequest('/validation');
    return {
      source: 'backend', checked: d.tasks_checked ?? d.checked ?? 0, agreementRate: d.agreement_rate ?? null, quarantined: d.quarantined ?? 0,
      injected: d.injected_errors ?? d.injected ?? null, caught: d.caught ?? null, catchRate: d.catch_rate ?? null,
      method: d.method ?? 'Deterministic answer regeneration',
    };
  }
  const tasks = read(TASKS_KEY).filter((t) => t.meta);
  const agree = tasks.filter((t) => verifyTask(t).ok).length;
  const m = runMutationTest(tasks);
  return {
    source: 'demo', checked: tasks.length, agreementRate: tasks.length ? agree / tasks.length : null, quarantined: tasks.length - agree,
    injected: m.injected, caught: m.caught, catchRate: m.injected ? m.caught / m.injected : null,
    method: 'Deterministic checks against mock task metadata',
  };
}
