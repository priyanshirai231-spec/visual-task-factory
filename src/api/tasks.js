import { API_URL, USE_MOCK, apiRequest } from './client.js';
import { mockGenerate } from './mock.js';
import { getEvaluations } from './evals.js';
import { summarize } from './analysis.js';
import { loadHistory, saveTask } from './store.js';


// The backend's response shape may differ; map whatever field names it uses here.
function toImageSrc(d) {
  const raw = d.image_url || d.image_base64 || d.image || d.image_path;
  if (!raw) return null;
  if (/^(data:|https?:)/.test(raw)) return raw;
  if (raw.startsWith('/')) return `${API_URL}${raw}`;
  return `data:image/png;base64,${raw}`;
}

export function normalizeTask(d, fallback = {}) {
  return {
    id: d.task_id ?? d.id ?? `local-${Date.now()}`,
    category: d.category ?? fallback.category,
    difficulty: d.difficulty ?? fallback.difficulty,
    imageSrc: toImageSrc(d),
    question: d.question ?? '',
    answer: d.answer ?? d.reference_answer ?? null,
  };
}

// Generate a new task
export async function generateTask(payload) {
  return await apiRequest("/tasks/generate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// Dashboard numbers are derived from persisted backend evaluation records outside demo mode.
export async function getStats() {
  const history = loadHistory();
  const { evals, source } = await getEvaluations();
  const summary = summarize(evals);
  if (!USE_MOCK) {
    const metrics = await apiRequest('/metrics').catch(() => null);
    return {
      source: 'backend',
      evals,
      total_tasks: metrics?.tasks ?? 0,
      models_tested: metrics?.models?.length ?? 0,
      overall_accuracy: summary.accuracy,
      recent_evaluations: evals.slice(0, 6),
    };
  }
  return {
    source,
    evals,
    total_tasks: Math.max(history.length, new Set(evals.map((e) => e.taskId)).size),
    models_tested: new Set(evals.map((e) => e.model)).size,
    overall_accuracy: summary.accuracy,
    recent_evaluations: evals.slice(0, 6),
  };
}

export async function getRecentTasks(limit = 8) {
  if (USE_MOCK) {
    return {
      source: 'mock',
      tasks: loadHistory().slice(0, limit).map((task) => ({
        id: task.id,
        category: task.category,
        difficulty: task.difficulty,
        imageSrc: task.imageSrc,
        question: task.question,
      })),
    };
  }

  const data = await apiRequest(`/tasks?limit=${encodeURIComponent(limit)}`);
  return {
    source: 'backend',
    tasks: (data.tasks ?? []).map((task) => ({
      ...normalizeTask(task),
      chartType: task.chart_type,
      createdAt: task.created_at,
    })),
  };
}