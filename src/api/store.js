// Browser-side storage. Used as a fallback so every page works before the backend endpoints exist.
const TASKS = 'vtf:history';
const EVALS = 'vtf:evals';

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) ?? []; } catch { return []; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ } };

export const loadHistory = () => read(TASKS);
export function saveTask(task) {
  write(TASKS, [{ ...task, createdAt: new Date().toISOString() }, ...loadHistory()].slice(0, 200));
}

export const loadEvals = () => read(EVALS);
export const setEvals = (list) => write(EVALS, list);
export function saveEval(record) {
  write(EVALS, [record, ...loadEvals()].slice(0, 1000));
}
