import { api, USE_MOCK } from './client.js';
import { mockEvaluate, demoEvals } from './mock.js';
import { loadEvals, saveEval, setEvals } from './store.js';
import { MODELS } from '../constants.js';

// Map whatever field names the backend uses onto one shape. Edit here if the backend differs.
export function normalizeEval(d = {}) {
  return {
    id: d.id ?? d.evaluation_id ?? `${d.task_id}-${d.model}-${d.created_at ?? Date.now()}`,
    taskId: d.task_id ?? d.taskId ?? null,
    model: d.model ?? d.model_name ?? 'unknown',
    category: d.category ?? null,
    difficulty: d.difficulty ?? null,
    correct: Boolean(d.correct ?? d.is_correct ?? d.status === 'correct'),
    modelAnswer: d.model_answer ?? d.response ?? d.prediction ?? null,
    correctAnswer: d.correct_answer ?? d.answer ?? d.reference_answer ?? null,
    responseTimeMs: d.response_time_ms ?? d.latency_ms ?? (d.response_time != null ? d.response_time * 1000 : null),
    createdAt: d.created_at ?? d.timestamp ?? new Date().toISOString(),
  };
}

export async function getModels() {
  if (USE_MOCK) return MODELS;
  try {
    const { data } = await api.get('/models');
    const list = (Array.isArray(data) ? data : data.models ?? []).map((m) =>
      typeof m === 'string' ? { id: m, name: m } : { id: m.id ?? m.name, name: m.name ?? m.id }
    );
    return list.length ? list : MODELS;
  } catch {
    return MODELS;
  }
}

export async function evaluateTask({ task, model, response }) {
  const raw = USE_MOCK
    ? await mockEvaluate({ task, model, response })
    : (await api.post('/evaluate', { task_id: task.id, model, ...(response ? { response } : {}) })).data;
  const norm = normalizeEval(raw);
  const record = {
    ...norm,
    taskId: task.id,
    model,
    category: task.category ?? norm.category,
    difficulty: task.difficulty ?? norm.difficulty,
    correctAnswer: norm.correctAnswer ?? task.answer ?? null,
  };
  saveEval(record);
  return record;
}

// All evaluations, newest first. Comparison, Analytics and Dashboard are computed from this list.
export async function getEvaluations() {
  if (USE_MOCK) {
    if (loadEvals().length === 0) setEvals(demoEvals());
    return { evals: loadEvals(), source: 'mock' };
  }
  try {
    const { data } = await api.get('/results');
    const list = (Array.isArray(data) ? data : data.results ?? []).map(normalizeEval);
    return { evals: list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)), source: 'api' };
  } catch {
    return { evals: loadEvals(), source: 'local' };
  }
}
