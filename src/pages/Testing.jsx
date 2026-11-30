import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PageHeader, Card, Button, ErrorBanner, Skeleton, EmptyState } from '../components/ui.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getModels, evaluateTask } from '../api/evals.js';
import { generateTask } from '../api/tasks.js';
import { loadHistory } from '../api/store.js';
import { fmtMs } from '../api/analysis.js';
import { errorMessage } from '../api/client.js';
import { CATEGORIES, categoryLabel } from '../constants.js';

const inputClass = 'w-full rounded-md border border-line bg-white px-3 py-2 text-sm';

export default function Testing() {
  const location = useLocation();
  const [tasks, setTasks] = useState(() => loadHistory().filter((t) => t.imageSrc).slice(0, 25));
  const [taskId, setTaskId] = useState(location.state?.taskId ?? tasks[0]?.id ?? '');
  const task = tasks.find((t) => t.id === taskId) ?? tasks[0] ?? null;

  const { data: models, loading: modelsLoading } = useAsync(getModels);
  const [model, setModel] = useState('');
  const activeModel = model || models?.[0]?.id || '';

  const [response, setResponse] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  function resetResult() { setResult(null); setError(null); setResponse(''); }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await evaluateTask({ task, model: activeModel, response: response.trim() }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleNewTask() {
    setCreating(true);
    resetResult();
    try {
      const t = await generateTask({ category: task?.category ?? CATEGORIES[0].id, difficulty: task?.difficulty ?? 'medium' });
      setTasks(loadHistory().filter((x) => x.imageSrc).slice(0, 25));
      setTaskId(t.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <PageHeader title="AI testing" subtitle="Send a task to a model and see whether it answers correctly." />

      {!task ? (
        <div className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <EmptyState>
            There is no task to test yet.{' '}
            <Link to="/generate" className="text-brand underline">Open the generator</Link> or{' '}
            <button onClick={handleNewTask} disabled={creating} className="text-brand underline">{creating ? 'generating…' : 'generate one now'}</button>.
          </EmptyState>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Task">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="task-select">Choose a task</label>
              <select id="task-select" value={task.id} onChange={(e) => { setTaskId(e.target.value); resetResult(); }} className={`${inputClass} max-w-xs`}>
                {tasks.map((t) => <option key={t.id} value={t.id}>{categoryLabel(t.category)} · {t.id}</option>)}
              </select>
              <Button variant="secondary" onClick={handleNewTask} disabled={creating}>{creating ? 'Generating…' : 'New task'}</Button>
            </div>
            <img src={task.imageSrc} alt="Visual task" className="max-h-[360px] w-full rounded-md border border-line bg-paper object-contain" />
            <p className="mt-3 text-lg">{task.question}</p>
          </Card>

          <div className="space-y-4">
            <Card title="Run evaluation">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="model" className="mb-1 block text-sm font-medium">Model</label>
                  {modelsLoading ? <Skeleton className="h-10" /> : (
                    <select id="model" value={activeModel} onChange={(e) => setModel(e.target.value)} className={inputClass}>
                      {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  )}
                </div>
                <div>
                  <label htmlFor="response" className="mb-1 block text-sm font-medium">Model response</label>
                  <textarea id="response" rows={3} value={response} onChange={(e) => setResponse(e.target.value)} className={inputClass} placeholder="Type the model's answer, or leave empty to let the backend run the model." />
                </div>
                <Button type="submit" disabled={busy || !activeModel} className="w-full">{busy ? 'Evaluating…' : 'Evaluate'}</Button>
              </form>
            </Card>

            {error && <ErrorBanner message={error} />}

            {busy && <Skeleton className="h-32" />}

            {result && !busy && (
              <Card title="Result">
                <div className={`mb-3 inline-block rounded-md px-3 py-1 text-sm font-medium ${result.correct ? 'bg-green-50 text-good' : 'bg-red-50 text-bad'}`}>
                  {result.correct ? 'Correct' : 'Incorrect'}
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted">Model answer</dt><dd>{result.modelAnswer ?? '—'}</dd>
                  <dt className="text-muted">Correct answer</dt><dd className="font-medium">{result.correctAnswer ?? '—'}</dd>
                  <dt className="text-muted">Response time</dt><dd>{fmtMs(result.responseTimeMs)}</dd>
                </dl>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}
