import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { PageHeader, Card, StatCard, Button, ErrorBanner, Skeleton, EmptyState } from '../components/ui.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getEvaluations } from '../api/evals.js';
import { summarize, byCategory, fmtPct, fmtMs, fmtDate, downloadCsv } from '../api/analysis.js';
import { errorMessage } from '../api/client.js';
import { categoryLabel } from '../constants.js';

const selectClass = 'rounded-md border border-line bg-white px-3 py-2 text-sm';
const PAGE = 15;

export default function Analytics() {
  const { data, error, loading, reload } = useAsync(getEvaluations);
  const [model, setModel] = useState('all');
  const [category, setCategory] = useState('all');
  const [visible, setVisible] = useState(PAGE);

  const all = data?.evals ?? [];
  const evals = all.filter((e) => (model === 'all' || e.model === model) && (category === 'all' || (e.category ?? 'unknown') === category));
  const stats = summarize(evals);
  const modelOptions = [...new Set(all.map((e) => e.model))];
  const categoryOptions = [...new Set(all.map((e) => e.category ?? 'unknown'))];
  const catData = byCategory(evals).map((c) => ({ name: c.label, accuracy: Math.round(c.accuracy) }));
  const pieData = [{ name: 'Correct', value: stats.correct }, { name: 'Incorrect', value: stats.incorrect }];

  return (
    <>
      <PageHeader
        title="Results & analytics"
        subtitle="Evaluation history and performance."
        action={<Button variant="secondary" onClick={() => downloadCsv(evals)} disabled={evals.length === 0}>Download CSV report</Button>}
      />

      {error && <ErrorBanner message={errorMessage(error)} onRetry={reload} />}
      {loading && <Skeleton className="h-64" />}

      {data && all.length === 0 && (
        <EmptyState>No evaluations yet. <Link to="/test" className="text-brand underline">Test a model</Link> to see analytics.</EmptyState>
      )}

      {data && all.length > 0 && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-3">
            <label className="text-sm">
              <span className="mr-2 text-muted">Model</span>
              <select value={model} onChange={(e) => { setModel(e.target.value); setVisible(PAGE); }} className={selectClass}>
                <option value="all">All models</option>
                {modelOptions.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="mr-2 text-muted">Category</span>
              <select value={category} onChange={(e) => { setCategory(e.target.value); setVisible(PAGE); }} className={selectClass}>
                <option value="all">All categories</option>
                {categoryOptions.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Evaluations" value={stats.total} />
            <StatCard label="Accuracy" value={fmtPct(stats.accuracy)} note={`${stats.correct} correct, ${stats.incorrect} incorrect`} />
            <StatCard label="Avg response time" value={fmtMs(stats.avgMs)} />
            <StatCard label="Models" value={new Set(evals.map((e) => e.model)).size} />
          </div>

          {evals.length === 0 ? (
            <EmptyState>No evaluations match these filters.</EmptyState>
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-2">
                <Card title="Correct vs incorrect">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} label>
                          <Cell fill="#15803D" />
                          <Cell fill="#B42318" />
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="mt-2 text-center text-sm text-muted">Green is correct, red is incorrect.</p>
                </Card>

                <Card title="Accuracy by category">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={catData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#D9DFDA" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                        <Tooltip formatter={(v) => `${v}%`} />
                        <Bar dataKey="accuracy" fill="#0E6F68" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>

              <Card title="Evaluation history">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="text-muted">
                      <tr className="border-b border-line">
                        <th className="py-2 pr-4 font-medium">Time</th>
                        <th className="py-2 pr-4 font-medium">Model</th>
                        <th className="py-2 pr-4 font-medium">Category</th>
                        <th className="py-2 pr-4 font-medium">Difficulty</th>
                        <th className="py-2 pr-4 font-medium">Benchmark</th>
                        <th className="py-2 pr-4 font-medium">Result</th>
                        <th className="py-2 font-medium">Response time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {evals.slice(0, visible).map((e) => (
                        <tr key={e.id} className="border-b border-line last:border-0">
                          <td className="py-2 pr-4">{fmtDate(e.createdAt)}</td>
                          <td className="py-2 pr-4">{e.model}</td>
                          <td className="py-2 pr-4">{categoryLabel(e.category)}</td>
                          <td className="py-2 pr-4 capitalize">{e.difficulty ?? '—'}</td>
                          <td className="py-2 pr-4 font-mono text-xs" title={e.benchmarkId ?? ''}>{e.benchmarkId ? e.benchmarkId.slice(0, 8) : 'Individual'}</td>
                          <td className={`py-2 pr-4 ${e.correct ? 'text-good' : 'text-bad'}`}>{e.correct ? 'Correct' : 'Incorrect'}</td>
                          <td className="py-2 tabular-nums">{fmtMs(e.responseTimeMs)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {visible < evals.length && (
                  <Button variant="secondary" className="mt-3" onClick={() => setVisible((v) => v + PAGE)}>Show more</Button>
                )}
              </Card>
            </>
          )}
        </div>
      )}
    </>
  );
}
