// Small localStorage-backed store for generated tasks and scored evaluations (newest first).
const TASKS = 'vtf.history.v1';
const EVALS = 'vtf.evals.v1';

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)) ?? []; } catch { return []; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full: keep running */ }
}

export const loadHistory = () => read(TASKS);
export function saveTask(task) {
  write(TASKS, [task, ...read(TASKS).filter((t) => t.id !== task.id)].slice(0, 100));
}
export function clearHistory() { write(TASKS, []); }
export const loadEvals = () => read(EVALS);
export function saveEval(record) { write(EVALS, [record, ...read(EVALS)].slice(0, 3000)); }
export function setEvals(list) { write(EVALS, list); }
