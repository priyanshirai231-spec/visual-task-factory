import { api, USE_MOCK, apiRequest } from './client.js';
import { mockEvaluate, demoEvals } from './mock.js';
import { loadEvals, saveEval, setEvals } from './store.js';
import { MODELS } from '../constants.js';
import { getCapabilities, runEvaluation } from './factory.js';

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
    benchmarkId: d.benchmark_id ?? d.benchmarkId ?? null,
    responseTimeMs: d.response_time_ms ?? d.latency_ms ?? (d.response_time != null ? d.response_time * 1000 : null),
    createdAt: d.created_at ?? d.timestamp ?? new Date().toISOString(),
  };
}

// Models come from GET /capabilities when the backend has it, otherwise from the labels in constants.js.
export async function getModels() {
  const capabilities = await getCapabilities();

  return Array.isArray(capabilities?.models)
    ? capabilities.models
    : MODELS;
}

// Runs the model (or scores a typed answer) and scores it in the backend, never in the browser.
// Pass `response` to score a typed answer instead of calling a model; pass `blind` to withhold the image.
export async function evaluateTask({ task, model, response, blind = false }) {
  return runEvaluation({ task, model, response: response || undefined, blind });
}

// All non-blind evaluations, newest first. Dashboard and Analytics are computed from this list.
export async function getEvaluations() {
  if (USE_MOCK) {
    if (loadEvals().length === 0) setEvals(demoEvals());
    return { evals: loadEvals(), source: 'mock' };
  }
  const data = await apiRequest('/evaluations');
  return { evals: (data?.evals ?? []).map(normalizeEval), source: 'backend' };
}
