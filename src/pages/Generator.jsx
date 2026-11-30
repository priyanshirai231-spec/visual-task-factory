import { useState } from 'react';
import { PageHeader, Card, Button, ErrorBanner, Skeleton, EmptyState } from '../components/ui.jsx';
import { CATEGORIES, DIFFICULTIES, categoryLabel } from '../constants.js';
import { generateTask, getDebug } from '../api/tasks.js';
import { errorMessage } from '../api/client.js';

function Choice({ selected, onClick, children, hint }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      title={hint}
      className={`rounded-md border px-3 py-2 text-left text-sm ${
        selected ? 'border-brand bg-brand-soft font-medium text-brand-dark' : 'border-line bg-white hover:bg-paper'
      }`}
    >
      {children}
    </button>
  );
}

export default function Generator() {
  const [category, setCategory] = useState(CATEGORIES[0].id);
  const [difficulty, setDifficulty] = useState('medium');
  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [debug, setDebug] = useState({ loading: false, data: null, error: null });

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    setShowAnswer(false);
    setDebug({ loading: false, data: null, error: null });
    try {
      setTask(await generateTask({ category, difficulty }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleDebug() {
    setDebug({ loading: true, data: null, error: null });
    try {
      setDebug({ loading: false, data: await getDebug(task.id), error: null });
    } catch (err) {
      setDebug({ loading: false, data: null, error: errorMessage(err) });
    }
  }

  return (
    <>
      <PageHeader title="Task generator" subtitle="Generate an image and question to test a multimodal model." />

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card title="Settings" className="self-start">
          <fieldset className="mb-4">
            <legend className="mb-2 text-sm font-medium">Category</legend>
            <div className="grid gap-2">
              {CATEGORIES.map((c) => (
                <Choice key={c.id} selected={category === c.id} onClick={() => setCategory(c.id)} hint={c.hint}>
                  {c.label}
                  <span className="block text-xs font-normal text-muted">{c.hint}</span>
                </Choice>
              ))}
            </div>
          </fieldset>

          <fieldset className="mb-5">
            <legend className="mb-2 text-sm font-medium">Difficulty</legend>
            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTIES.map((d) => (
                <Choice key={d.id} selected={difficulty === d.id} onClick={() => setDifficulty(d.id)}>
                  {d.label}
                </Choice>
              ))}
            </div>
          </fieldset>

          <Button onClick={handleGenerate} disabled={loading} className="w-full">
            {loading ? 'Generating…' : task ? 'Generate another task' : 'Generate task'}
          </Button>
        </Card>

        <div className="min-w-0 space-y-4">
          {error && <ErrorBanner message={error} onRetry={handleGenerate} />}

          {loading && (
            <Card>
              <Skeleton className="aspect-[4/3] w-full max-w-xl" />
              <Skeleton className="mt-4 h-6 w-2/3" />
            </Card>
          )}

          {!loading && !task && !error && <EmptyState>Pick a category and difficulty, then select Generate task.</EmptyState>}

          {!loading && task && (
            <Card>
              <div className="mb-3 flex flex-wrap gap-2 text-xs text-muted">
                <span className="rounded bg-paper px-2 py-1">{categoryLabel(task.category)}</span>
                <span className="rounded bg-paper px-2 py-1 capitalize">{task.difficulty}</span>
                <span className="rounded bg-paper px-2 py-1">ID {task.id}</span>
              </div>

              {task.imageSrc ? (
                <img src={task.imageSrc} alt="Generated visual task" className="max-h-[480px] w-full max-w-xl rounded-md border border-line bg-paper object-contain" />
              ) : (
                <EmptyState>The backend response had no image. Check field names in normalizeTask().</EmptyState>
              )}

              <div className="mt-4">
                <div className="text-sm text-muted">Question</div>
                <p className="mt-1 text-lg">{task.question || '—'}</p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {task.answer != null && (
                  <Button variant="secondary" onClick={() => setShowAnswer((v) => !v)}>
                    {showAnswer ? 'Hide reference answer' : 'Show reference answer'}
                  </Button>
                )}
                <Button variant="secondary" onClick={handleDebug} disabled={debug.loading}>
                  {debug.loading ? 'Loading…' : 'View debug data'}
                </Button>
              </div>

              {showAnswer && <p className="mt-3 rounded-md bg-brand-soft p-3 text-sm">Reference answer: <strong>{String(task.answer)}</strong></p>}
              {debug.error && <div className="mt-3"><ErrorBanner message={debug.error} /></div>}
              {debug.data && (
                <pre className="mt-3 max-h-72 overflow-auto rounded-md bg-ink p-3 text-xs text-white">{JSON.stringify(debug.data, null, 2)}</pre>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
