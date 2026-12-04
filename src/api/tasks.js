import { api, API_URL, USE_MOCK, apiRequest } from './client.js';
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
  const data = await apiRequest("/tasks/generate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const task = normalizeTask(data, payload);
  saveTask(task);
  return task;
}

// Fetch debugging information
export async function getDebug(taskId) {
  return await apiRequest(`/debug/${encodeURIComponent(taskId)}`);
}

// Dashboard numbers. Evaluation figures come from GET /results; GET /stats may optionally override total_tasks.
export async function getStats() {
  const history = loadHistory();
  const { evals, source } = await getEvaluations();
  const summary = summarize(evals);
  let totalTasks = Math.max(history.length, new Set(evals.map((e) => e.taskId)).size);
  if (!USE_MOCK) {
    try { totalTasks = (await api.get('/stats')).data.total_tasks ?? totalTasks; } catch { /* optional endpoint */ }
  }
  return {
    source,
    evals,
    total_tasks: totalTasks,
    models_tested: new Set(evals.map((e) => e.model)).size,
    overall_accuracy: summary.accuracy,
    recent_evaluations: evals.slice(0, 6),
  };
}