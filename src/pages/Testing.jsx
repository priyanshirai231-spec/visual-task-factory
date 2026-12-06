import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PageHeader, Card, Button, ErrorBanner, Skeleton, EmptyState } from '../components/ui.jsx';
import { EvidenceImage, BoxKey, CertificateChips } from '../components/TaskViews.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getModels, evaluateTask } from '../api/evals.js';
import { generatePair, getCapabilities, listTasks } from '../api/factory.js';
import { fmtMs } from '../api/analysis.js';
import { errorMessage } from '../api/client.js';
import { CATEGORIES, categoryLabel, errorLabel } from '../constants.js';

const inputClass = 'w-full rounded-md border border-line bg-white px-3 py-2 text-sm';

export default function Testing() {
  const location = useLocation();
  const [tasks, setTasks] = useState(() => listTasks().filter((t) => t.imageSrc).slice(0, 40));
  const [taskId, setTaskId] = useState(location.state?.taskId ?? tasks[0]?.id ?? '');
  const task = tasks.find((t) => t.id === taskId) ?? tasks[0] ?? null;

  const { data: models, loading: modelsLoading } = useAsync(getModels);
  const { data: caps } = useAsync(getCapabilities);
  const [model, setModel] = useState('');
  const [mode, setMode] = useState('auto');
  const activeModel = model || models?.[0]?.id || '';
  const [blind, setBlind] = useState(false);
  const [response, setResponse] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const canBlind = Boolean(caps?.blind) && task?.category !== 'abstain';
  const manual = mode === 'manual';

  function resetResult() { setResult(null); setError(null); setResponse(''); }

  async function handleRun(e) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await evaluateTask({ task, model: activeModel, response: manual ? response.trim() : undefined, blind: blind && canBlind && !manual }));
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
      const { original } = await generatePair({ category: task?.category ?? CATEGORIES[0].id, difficulty: task?.difficulty ?? 'medium' });
      setTasks(listTasks().filter((x) => x.imageSrc).slice(0, 40));
      setTaskId(original.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <PageHeader title="AI testing" subtitle="Send a task to a model and see whether it answers correctly. Scoring happens on the backend." />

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
            <EvidenceImage src={task.imageSrc} alt="Visual task" boxes={task.evidenceBoxes} show={Boolean(result)} />
            {result && task.evidenceBoxes?.length > 0 && <BoxKey />}
            <CertificateChips task={task} />
            <p className="mt-3 text-lg">{task.question}</p>
          </Card>

          <div className="space-y-4">
            <Card title="Run evaluation">
              <form onSubmit={handleRun} className="space-y-4">
                <div className="inline-flex rounded-md border border-line p-0.5 text-sm" role="group" aria-label="How to get the answer">
                  {[['auto', 'Run the model'], ['manual', 'Type an answer']].map(([id, label]) => (
                    <button key={id} type="button" onClick={() => setMode(id)} aria-pressed={mode === id}
                      className={`rounded px-3 py-1.5 ${mode === id ? 'bg-brand-soft font-medium text-brand-dark' : 'text-muted'}`}>{label}</button>
                  ))}
                </div>

                <div>
                  <label htmlFor="model" className="mb-1 block text-sm font-medium">Model being tested</label>

                    {modelsLoading ? (
                      <Skeleton className="h-10" />
                    ) : (
                      <select
                        id="model"
                        value={activeModel}
                        onChange={(e) => setModel(e.target.value)}
                        className={inputClass}
                        disabled={manual || !Array.isArray(models) || models.length === 0}
                      >
                        {Array.isArray(models) && models.length > 0 ? (
                          (models ?? []).map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))
                        ) : (
                          <option value="">No models available</option>
                        )}
                      </select>
                    )}

                </div>
                {!modelsLoading && caps?.source === 'backend' && models?.length === 0 && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-warn">
                    No model provider is configured. You can still type an answer and have the backend score it.
                  </p>
                )}

                {manual ? (
                  <div>
                    <label htmlFor="response" className="mb-1 block text-sm font-medium">Answer the model gave</label>
                    <textarea id="response" rows={3} required value={response} onChange={(e) => setResponse(e.target.value)} className={inputClass}
                      placeholder="Type the answer the model gave, for example B or 42. It is scored on the backend." />
                  </div>
                ) : (
                  <label className={`flex items-start gap-2 text-sm ${canBlind ? '' : 'opacity-50'}`}>
                    <input type="checkbox" className="mt-1" checked={blind && canBlind} disabled={!canBlind} onChange={(e) => setBlind(e.target.checked)} />
                    <span>
                      Blind test: withhold the image
                      <span className="block text-xs text-muted">
                        {canBlind ? 'A model that still answers correctly is guessing from the question, not reading the image.' : 'Not available for this task or backend.'}
                      </span>
                    </span>
                  </label>
                )}

                <Button type="submit" disabled={busy || (!manual && !activeModel) || (manual && !response.trim())} className="w-full">
                  {busy ? (manual ? 'Scoring…' : 'Running model…') : manual ? 'Score answer' : blind && canBlind ? 'Run blind test' : 'Run model'}
                </Button>
              </form>
            </Card>

            {error && <ErrorBanner message={error} />}
            {busy && <Skeleton className="h-32" />}

            {result && !busy && (
              <Card title="Result">
                <div className={`mb-3 inline-block rounded-md px-3 py-1 text-sm font-medium ${result.correct ? 'bg-green-50 text-good' : 'bg-red-50 text-bad'}`}>
                  {result.correct ? 'Correct' : 'Incorrect'}{result.blind ? ' (blind)' : ''}
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted">Model answer</dt><dd>{result.modelAnswer ?? '—'}</dd>
                  <dt className="text-muted">Reference answer</dt><dd className="font-medium">{result.correctAnswer ?? '—'}</dd>
                  {!result.correct && result.errorCategory && <><dt className="text-muted">Why it failed</dt><dd>{errorLabel(result.errorCategory)}</dd></>}
                  <dt className="text-muted">Response time</dt><dd>{fmtMs(result.responseTimeMs)}</dd>
                </dl>
                {result.scoredBy?.startsWith('demo') && <p className="mt-3 text-xs text-muted">Demo mode: the model answer is simulated.</p>}
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}
