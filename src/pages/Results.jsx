import { useState } from 'react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { PageHeader, Card, StatCard, Button, ErrorBanner, Skeleton, EmptyState } from '../components/ui.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getCapabilities, getMetrics, getValidation, resetResults, runBenchmark } from '../api/factory.js';
import { errorMessage, USE_MOCK } from '../api/client.js';
import { errorLabel, modelName } from '../constants.js';

const COLORS = ['#0E6F68', '#D9822B', '#4F5BD5', '#C2456B'];
const DIFFS = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
const pts = (v) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${Math.round(v * 100)} pts`);
const num = (v) => (v == null ? null : Math.round(v * 100));

function Help({ children }) { return <p className="mt-2 text-xs text-muted">{children}</p>; }

export default function Results() {
  const { data: caps } = useAsync(getCapabilities);
  const metricsQ = useAsync(getMetrics);
  const validationQ = useAsync(getValidation);
  const [pairs, setPairs] = useState(12);
  const [blind, setBlind] = useState(true);
  const [selected, setSelected] = useState(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState(null);
  const [notes, setNotes] = useState([]);
  const [benchmarkId, setBenchmarkId] = useState(null);

  const models = caps?.models ?? [];
  const chosen = selected ?? models.map((m) => m.id);
  const metrics = metricsQ.data;
  const rows = metrics?.models ?? [];
  const validation = validationQ.data;

  async function start() {
    setRunning(true);
    setError(null);
    setNotes([]);
    setBenchmarkId(null);
    setProgress({
      done: 0,
      total: pairs * 2 * chosen.length * (blind && caps.blind ? 2 : 1),
    });
    try {
      const out = await runBenchmark({ pairs, models: chosen, categories: caps.categories, blind: blind && caps.blind, onProgress: setProgress });
      setNotes(out.errors);
      setBenchmarkId(out.benchmarkId);
      await Promise.all([metricsQ.refetch(), validationQ.refetch()]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRunning(false);
    }
  }

  function reset() {
    resetResults();
    metricsQ.refetch();
    validationQ.refetch();
  }

  const accuracyChart = rows.map((m) => ({ name: modelName(m.model), Accuracy: num(m.accuracy), 'Pair accuracy': num(m.pairAccuracy) }));
  const diffChart = DIFFS.map(([id, label]) => ({ difficulty: label, ...Object.fromEntries(rows.map((m) => [modelName(m.model), num(m.byDifficulty[id])])) }));
  const errorKeys = [...new Set(rows.flatMap((m) => Object.keys(m.errors)))];
  const source = metrics?.source;

  return (
    <>
      <PageHeader title="Results" subtitle="How well each model reads the images, and whether the benchmark itself can be trusted." />

      <Card title="Run a benchmark" className="mb-6">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="pairs" className="mb-1.5 block text-[13px] font-medium text-ink/80">Pairs</label>
              <input id="pairs" type="number" min={1} max={50} value={pairs} onChange={(e) => setPairs(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
              className="w-24 rounded-lg border border-line bg-white px-3 py-2 text-sm" />
          </div>
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-ink/80">Models</legend>
            <div className="flex flex-wrap gap-3 text-sm">
              {models.map((m) => (
                <label key={m.id} className="flex items-center gap-1.5">
                  <input type="checkbox" checked={chosen.includes(m.id)}
                    onChange={(e) => setSelected(e.target.checked ? [...chosen, m.id] : chosen.filter((x) => x !== m.id))} />
                  {m.name}
                </label>
              ))}
            </div>
          </fieldset>
          {!USE_MOCK && caps && models.length === 0 && (
            <p className="w-full rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-warn">
              No backend model provider is configured, so automated benchmarks are unavailable. Task generation, persistence, and manual answer scoring still use the backend.
            </p>
          )}
          <label className={`flex items-center gap-1.5 pb-2 text-sm ${caps?.blind ? '' : 'opacity-50'}`}>
            <input type="checkbox" checked={blind && Boolean(caps?.blind)} disabled={!caps?.blind} onChange={(e) => setBlind(e.target.checked)} />
            Include blind runs
          </label>
          <Button onClick={start} disabled={running || !caps || chosen.length === 0}>{running ? 'Running…' : 'Run benchmark'}</Button>
          {USE_MOCK && <Button variant="secondary" onClick={reset} disabled={running}>Reset results</Button>}
        </div>
        {running && (
          <div className="mt-4" role="status" aria-live="polite">
            <div className="h-2 overflow-hidden rounded bg-paper"><div className="h-full bg-brand transition-all" style={{ width: `${Math.round((progress.done / Math.max(progress.total, 1)) * 100)}%` }} /></div>
            <p className="mt-1 text-xs text-muted">{progress.done} of {progress.total} model calls</p>
          </div>
        )}
        {error && <div className="mt-3"><ErrorBanner message={error} /></div>}
        {notes.length > 0 && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-warn">Some calls failed: {notes.join(' · ')}</p>}
        <Help>Pairs are generated across reasoning types and difficulties. Each model receives both visual variants; optional blind runs add an image-withheld evaluation for each task.</Help>
        {benchmarkId && (
          <p className="mt-2 text-xs text-muted">Benchmark ID: <code title={benchmarkId}>{benchmarkId}</code></p>
        )}
      </Card>

      {metricsQ.error && <ErrorBanner message={errorMessage(metricsQ.error)} onRetry={metricsQ.refetch} />}

      {metricsQ.loading ? (
        <div className="grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState>No results yet. Run a benchmark above to fill this page.</EmptyState>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Model calls scored" value={metrics.totals.runs} />
            <StatCard label="Twin pairs" value={metrics.totals.pairs} />
            <StatCard label="Models compared" value={rows.length} />
          </div>

          <Card title="Scoreboard">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-[13px] text-muted">
                  <tr>
                    {['Model', 'Tasks', 'Accuracy', 'Pair accuracy', 'Guess signal', 'Blind gap', 'Abstention'].map((h) => <th key={h} className="py-2.5 pr-4 font-medium">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m.model} className="border-b border-line last:border-0">
                      <td className="py-2.5 pr-4 font-medium">{modelName(m.model)}</td>
                      <td className="pr-4">{m.n}</td>
                      <td className="pr-4">{pct(m.accuracy)}</td>
                      <td className="pr-4 font-medium">{pct(m.pairAccuracy)}</td>
                      <td className="pr-4">{pct(m.oneSidedRate)}</td>
                      <td className="pr-4">{pts(m.blindGap)}</td>
                      <td className="pr-4">{pct(m.abstentionAccuracy)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Help>
              Pair accuracy: both twins right. Guess signal: share of pairs where the model got exactly one twin right, which suggests it answered from habit instead of reading the image.
              Blind gap: accuracy with the image minus accuracy with the image withheld (unanswerable questions excluded); a small gap means the question leaks its own answer.
              Abstention: correctly saying "cannot be determined" when the data is not shown.
            </Help>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Accuracy vs pair accuracy">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={accuracyChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#D9DFDA" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Accuracy" fill="#0E6F68" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Pair accuracy" fill="#D9822B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card title="Accuracy as difficulty rises">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={diffChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#D9DFDA" vertical={false} />
                    <XAxis dataKey="difficulty" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    {rows.map((m, i) => <Line key={m.model} type="monotone" dataKey={modelName(m.model)} stroke={COLORS[i % COLORS.length]} strokeWidth={2} connectNulls />)}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card title="Why models fail">
            {errorKeys.length === 0 ? <p className="text-sm text-muted">No errors recorded yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line text-[13px] text-muted">
                    <tr><th className="py-2.5 pr-4 font-medium">Failure type</th>{rows.map((m) => <th key={m.model} className="pr-4 font-medium">{modelName(m.model)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {errorKeys.map((k) => (
                      <tr key={k} className="border-b border-line last:border-0">
                        <td className="py-2 pr-4">{errorLabel(k)}</td>
                        {rows.map((m) => <td key={m.model} className="pr-4">{m.errors[k] ?? 0}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Help>Each wrong answer is matched against the known distractors in the chart, so a failure is explained rather than just counted.</Help>
          </Card>
        </div>
      )}

      <Card title="Task validation" className="mt-6">
        {validationQ.loading ? <Skeleton className="h-20" /> : !validation ? (
          <p className="text-sm text-muted">No task reproducibility checks are available yet.</p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-4">
              <StatCard label="Tasks reproducibility-checked" value={validation.checked} />
              <StatCard label="Answer-key agreement" value={pct(validation.agreementRate)} />
              <StatCard label="Quarantined" value={validation.quarantined} />
              <StatCard label="Injected errors caught" value={validation.injected ? `${validation.caught}/${validation.injected}` : '—'} />
            </div>
            <Help>
              {validation.method}. This checks reproducibility, not independent pixel-level correctness.
              {validation.source === 'demo' ? ' (Demo engine.)' : ''}
            </Help>
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-warn">
              Independent visual audit: not implemented. The chart image is not independently read to verify its answer key.
            </p>
          </>
        )}
      </Card>
    </>
  );
}
