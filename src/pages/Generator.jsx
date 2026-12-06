import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader, Card, Button, ErrorBanner, Skeleton, EmptyState } from '../components/ui.jsx';
import { EvidenceImage, BoxKey, CertificateChips } from '../components/TaskViews.jsx';
import { CATEGORIES, CHARTS_BY_REASONING, CHART_TYPES, DIFFICULTIES, REASONING_TYPES, categoryLabel } from '../constants.js';
import { generatePair, getCapabilities } from '../api/factory.js';
import { useAsync } from '../hooks/useAsync.js';
import { errorMessage, USE_MOCK } from '../api/client.js';

function Choice({ selected, onClick, children, hint, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      title={hint}
      className={`rounded-lg border px-3 py-2.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        selected ? 'border-brand bg-brand-soft font-medium text-brand-dark' : 'border-line bg-white hover:bg-paper'
      }`}
    >
      {children}
    </button>
  );
}

export default function Generator() {
  const { data: caps } = useAsync(getCapabilities);
  const [category, setCategory] = useState(null);
  const [chartType, setChartType] = useState(null);
  const [difficulty, setDifficulty] = useState('medium');
  const [pair, setPair] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showBoxes, setShowBoxes] = useState(false);
  const [showAnswer, setShowAnswer] = useState(false);
  const categories = caps?.source === 'backend' ? REASONING_TYPES : CATEGORIES;
  const selectedCategory = categories.some((item) => item.id === category)
    ? category
    : categories[0]?.id ?? CATEGORIES[0].id;
  const chartOptions = (CHARTS_BY_REASONING[selectedCategory] ?? [])
    .filter((id) => caps?.chartTypes?.includes(id));
  const selectedChartType = chartOptions.includes(chartType) ? chartType : chartOptions[0];
  const task = pair?.original ?? null;
  const available = (id) => !caps || caps.categories.includes(id);

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    setShowAnswer(false);
    try {
      setPair(await generatePair({ category: selectedCategory, chartType: selectedChartType, difficulty }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <PageHeader title="Task generator" subtitle="Generate an image and question to test a multimodal model." />

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card title="Settings" className="self-start">
          <fieldset className="mb-4">
            <legend className="mb-1.5 text-[13px] font-medium text-ink/80">Question type</legend>
            <div className="grid gap-2">
              {categories.map((c) => (
                <Choice key={c.id} selected={selectedCategory === c.id} onClick={() => setCategory(c.id)} hint={c.hint} disabled={!available(c.id)}>
                  {c.label}
                  <span className="block text-xs font-normal text-muted">{available(c.id) ? c.hint : 'Not supported by the backend yet'}</span>
                </Choice>
              ))}
            </div>
          </fieldset>

          {caps?.source === 'backend' && (
            <fieldset className="mb-4">
              <label htmlFor="chart-family" className="mb-1.5 block text-[13px] font-medium text-ink/80">Chart family</label>
              <select
                id="chart-family"
                value={selectedChartType ?? ''}
                onChange={(event) => setChartType(event.target.value)}
                className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
              >
                {chartOptions.map((id) => (
                  <option key={id} value={id}>{CHART_TYPES.find((chart) => chart.id === id)?.label ?? id}</option>
                ))}
              </select>
            </fieldset>
          )}

          <fieldset className="mb-4">
            <legend className="mb-1.5 text-[13px] font-medium text-ink/80">Difficulty</legend>
            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTIES.map((d) => (
                <Choice key={d.id} selected={difficulty === d.id} onClick={() => setDifficulty(d.id)}>{d.label}</Choice>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">Harder charts have more bars or series and a smaller gap between the competing answers.</p>
          </fieldset>

          <Button onClick={handleGenerate} disabled={loading || !available(selectedCategory)} className="w-full">
            {loading ? 'Generating…' : task ? 'Generate another task' : 'Generate task'}
          </Button>
        </Card>

        <div className="min-w-0 space-y-6">
          {error && <ErrorBanner message={error} onRetry={handleGenerate} />}

          {loading && (
            <Card>
              <Skeleton className="aspect-[4/3] w-full max-w-xl" />
              <Skeleton className="mt-4 h-6 w-2/3" />
            </Card>
          )}

          {!loading && !task && !error && <EmptyState>Pick a question type and difficulty, then select Generate task.</EmptyState>}

          {!loading && task && (
            <Card>
              <div className="mb-3 flex flex-wrap gap-2 text-xs text-muted">
                <span className="rounded bg-paper px-2 py-1">{categoryLabel(task.category)}</span>
                <span className="rounded bg-paper px-2 py-1 capitalize">{task.difficulty}</span>
                <span className="rounded bg-paper px-2 py-1">ID {task.id}</span>
              </div>

              <EvidenceImage src={task.imageSrc} alt="Generated visual task" boxes={task.evidenceBoxes} show={showBoxes} />
              {showBoxes && task.evidenceBoxes?.length > 0 && <BoxKey />}
              <CertificateChips task={task} />

              <div className="mt-4">
                <div className="text-sm text-muted">Question</div>
                <p className="mt-1 text-lg">{task.question || '—'}</p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {task.evidenceBoxes?.length > 0 && (
                  <Button variant="secondary" onClick={() => setShowBoxes((v) => !v)}>{showBoxes ? 'Hide evidence regions' : 'Show evidence regions'}</Button>
                )}
                {USE_MOCK && task.answer != null && (
                  <Button variant="secondary" onClick={() => setShowAnswer((v) => !v)}>{showAnswer ? 'Hide reference answer' : 'Show reference answer'}</Button>
                )}
                {pair?.twin && <Link to="/twins" state={{ pair }}><Button variant="secondary">See the twin</Button></Link>}
                <Link to="/test" state={{ taskId: task.id }}><Button>Test this task</Button></Link>
              </div>

              {showAnswer && <p className="mt-3 rounded-lg bg-brand-soft p-3 text-sm">Reference answer: <strong>{String(task.answer)}</strong></p>}
              {!USE_MOCK && <p className="mt-3 text-xs text-muted">Reference answers stay on the backend and are returned only with a scored evaluation.</p>}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
