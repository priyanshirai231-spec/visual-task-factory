import { categoryLabel } from '../constants.js';

const avg = (a) => (a.length ? a.reduce((s, n) => s + n, 0) / a.length : null);

export function summarize(evals) {
  const total = evals.length;
  const correct = evals.filter((e) => e.correct).length;
  return {
    total,
    correct,
    incorrect: total - correct,
    accuracy: total ? (correct / total) * 100 : null,
    avgMs: avg(evals.map((e) => e.responseTimeMs).filter((n) => typeof n === 'number')),
  };
}

function groupBy(list, keyFn) {
  const map = {};
  list.forEach((item) => { (map[keyFn(item)] ??= []).push(item); });
  return Object.entries(map);
}

export function byCategory(evals) {
  return groupBy(evals, (e) => e.category ?? 'unknown').map(([category, list]) => ({
    category, label: categoryLabel(category), ...summarize(list),
  }));
}

export function byModel(evals) {
  return groupBy(evals, (e) => e.model)
    .map(([model, list]) => {
      const categories = byCategory(list);
      const weakest = categories.filter((c) => c.total >= 2).sort((a, b) => a.accuracy - b.accuracy).slice(0, 2);
      return { model, ...summarize(list), categories, weakest };
    })
    .sort((a, b) => b.accuracy - a.accuracy);
}

export const fmtPct = (v) => (v == null ? '—' : `${Math.round(v)}%`);
export const fmtMs = (v) => (v == null ? '—' : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`);
export const fmtDate = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export function downloadCsv(evals) {
  const head = ['time', 'task_id', 'benchmark_id', 'model', 'category', 'difficulty', 'result', 'model_answer', 'correct_answer', 'response_time_ms'];
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = evals.map((e) =>
    [e.createdAt, e.taskId, e.benchmarkId, e.model, e.category, e.difficulty, e.correct ? 'correct' : 'incorrect', e.modelAnswer, e.correctAnswer, e.responseTimeMs].map(cell).join(',')
  );
  const blob = new Blob([[head.join(','), ...rows].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `evaluation-report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
