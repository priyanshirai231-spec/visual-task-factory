import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { PageHeader, Card, Button, ErrorBanner, Skeleton, EmptyState } from '../components/ui.jsx';
import { EvidenceImage, BoxKey, CertificateChips, Verdict } from '../components/TaskViews.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { CATEGORIES, DIFFICULTIES, REASONING_TYPES, categoryLabel, modelName } from '../constants.js';
import { generatePair, getCapabilities, runPair } from '../api/factory.js';
import { errorMessage } from '../api/client.js';

const inputClass = 'rounded-lg border border-line bg-white px-3 py-2 text-sm transition-colors hover:border-brand/50';

function creditOf(r, visualTwin) {
  if (!r.original || !r.twin) return ['—', 'text-muted'];
  if (r.original.correct && r.twin.correct) return ['Pair credit', 'text-good'];
  if (r.original.correct !== r.twin.correct) {
    return [visualTwin ? 'Visual inconsistency' : 'Right once: possible guess', 'text-warn'];
  }
  return ['Both wrong', 'text-bad'];
}

function Panel({ title, task, reference, revealed, showBoxes }) {
  return (
    <Card title={title}>
      <EvidenceImage src={task.imageSrc} alt={`${title} chart`} boxes={task.evidenceBoxes} show={revealed && showBoxes} />
      <CertificateChips task={task} />
      <p className="mt-3 text-lg">{task.question}</p>
      <p className="mt-2 rounded-lg bg-paper p-2.5 text-sm">
        Reference answer: {reference != null ? <strong>{reference}</strong> : <span className="text-muted">hidden until a model is scored</span>}
      </p>
    </Card>
  );
}

export default function Twins() {
  const location = useLocation();
  const start = location.state?.pair ?? null;
  const { data: caps } = useAsync(getCapabilities);
  const categories = caps?.source === 'backend' ? REASONING_TYPES : CATEGORIES;
  const [category, setCategory] = useState(start?.original.category ?? 'chart');
  const [difficulty, setDifficulty] = useState(start?.original.difficulty ?? 'medium');
  const [pair, setPair] = useState(start);
  const [runs, setRuns] = useState({});
  const [model, setModel] = useState('all');
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [showBoxes, setShowBoxes] = useState(true);

  const models = caps?.models ?? [];
  const selectedCategory = categories.some((item) => item.id === category)
    ? category
    : categories[0]?.id ?? CATEGORIES[0].id;
  const backendPairs = caps?.source === 'backend';
  const available = (id) => !caps || caps.categories.includes(id);
  const entries = Object.entries(runs);
  const first = entries[0]?.[1];
  const refO = first?.original?.correctAnswer ?? null;
  const refT = first?.twin?.correctAnswer ?? null;

  async function generate() {
    setGenerating(true);
    setError(null);
    setRuns({});
    try {
      setPair(await generatePair({ category: selectedCategory, difficulty }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setGenerating(false);
    }
  }

  async function run() {
    setBusy(true);
    setError(null);
    const ids = model === 'all' ? models.map((m) => m.id) : [model];
    const settled = await Promise.allSettled(ids.map((id) => runPair({ pair, model: id })));
    const next = {}, errs = [];
    settled.forEach((s, i) => {
      if (s.status === 'fulfilled') next[ids[i]] = s.value;
      else errs.push(`${modelName(ids[i])}: ${errorMessage(s.reason)}`);
    });
    setRuns((prev) => ({ ...prev, ...next }));
    if (errs.length) setError(errs.join(' · '));
    setBusy(false);
  }

  return (
    <>
      <PageHeader
        title="Twin tasks"
        subtitle={backendPairs
          ? 'Each twin uses the same question and data with a different visual presentation. Pair credit measures whether the model reads both consistently.'
          : 'Each task comes with a twin: the same chart with one visual fact changed, so the correct answer flips. A model only earns pair credit by getting both right.'}
      />

      <Card className="mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="tw-cat" className="mb-1.5 block text-[13px] font-medium text-ink/80">Question type</label>
            <select id="tw-cat" className={inputClass} value={selectedCategory} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => <option key={c.id} value={c.id} disabled={!available(c.id)}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tw-diff" className="mb-1.5 block text-[13px] font-medium text-ink/80">Difficulty</label>
            <select id="tw-diff" className={inputClass} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              {DIFFICULTIES.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
          </div>
          <Button onClick={generate} disabled={generating || !available(selectedCategory)}>{generating ? 'Generating…' : pair ? 'New twin pair' : 'Generate twin pair'}</Button>
          {pair?.twin && (
            <>
              <div>
                <label htmlFor="tw-model" className="mb-1.5 block text-[13px] font-medium text-ink/80">Model</label>
                <select id="tw-model" className={inputClass} value={model} onChange={(e) => setModel(e.target.value)}>
                  <option value="all">All models</option>
                  {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
              <Button onClick={run} disabled={busy || models.length === 0}>{busy ? 'Running…' : 'Run on both twins'}</Button>
              {backendPairs && models.length === 0 && (
                <span className="text-xs text-muted">Configure a model in the backend to run pair evaluations. Manual scoring is available on AI testing.</span>
              )}
              <label className="flex items-center gap-2 pb-2 text-sm">
                <input type="checkbox" checked={showBoxes} onChange={(e) => setShowBoxes(e.target.checked)} />
                Show evidence after scoring
              </label>
            </>
          )}
        </div>
      </Card>

      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
      {caps && !caps.twins && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-warn">
          The backend does not return twin pairs yet (see BACKEND_CONTRACT.md), so only the original task is shown.
        </p>
      )}

      {generating && <div className="grid gap-6 lg:grid-cols-2"><Skeleton className="h-80" /><Skeleton className="h-80" /></div>}
      {!generating && !pair && <EmptyState>Generate a twin pair to compare the two charts side by side.</EmptyState>}

      {!generating && pair && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2 text-xs text-muted">
            <span className="rounded bg-paper px-2 py-1">{categoryLabel(pair.original.category)}</span>
            <span className="rounded bg-paper px-2 py-1 capitalize">{pair.original.difficulty}</span>
            <span className="rounded bg-paper px-2 py-1">{pair.pairId}</span>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Original" task={pair.original} reference={refO} revealed={entries.length > 0} showBoxes={showBoxes} />
            {pair.twin && <Panel title={backendPairs ? 'Twin (visual variant)' : 'Twin (one fact changed)'} task={pair.twin} reference={refT} revealed={entries.length > 0} showBoxes={showBoxes} />}
          </div>
          {backendPairs && pair.twin?.changeNote && (
            <p className="text-sm text-muted">{pair.twin.changeNote}</p>
          )}
          {entries.length > 0 && showBoxes && <BoxKey />}
          {refO != null && refT != null && refO !== refT && (
            <p className="rounded-lg bg-brand-soft p-3 text-sm">The reference answer flips from <strong>{refO}</strong> to <strong>{refT}</strong> because of one changed visual fact.</p>
          )}

          {entries.length > 0 && (
            <Card title="Scores">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line text-muted">
                    <tr><th className="py-2 pr-3 font-medium">Model</th><th className="pr-3 font-medium">Original</th><th className="pr-3 font-medium">Answered</th><th className="pr-3 font-medium">Twin</th><th className="pr-3 font-medium">Answered</th><th className="font-medium">Credit</th></tr>
                  </thead>
                  <tbody>
                    {entries.map(([id, r]) => {
                      const [credit, cls] = creditOf(r, backendPairs);
                      return (
                        <tr key={id} className="border-b border-line last:border-0">
                          <td className="py-2 pr-3 font-medium">{modelName(id)}</td>
                          <td className="pr-3"><Verdict run={r.original} /></td>
                          <td className="pr-3 text-muted">{r.original?.modelAnswer ?? '—'}</td>
                          <td className="pr-3"><Verdict run={r.twin} /></td>
                          <td className="pr-3 text-muted">{r.twin?.modelAnswer ?? '—'}</td>
                          <td className={`font-medium ${cls}`}>{credit}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {first?.original?.scoredBy?.startsWith('demo') && <p className="mt-3 text-xs text-muted">Demo mode: model answers are simulated.</p>}
            </Card>
          )}
        </div>
      )}
    </>
  );
}
