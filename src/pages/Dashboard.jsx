import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { PageHeader, Card, StatCard, Button, ErrorBanner, Skeleton, EmptyState } from '../components/ui.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getStats } from '../api/tasks.js';
import { errorMessage } from '../api/client.js';
import { categoryLabel } from '../constants.js';

const pct = (v) => (v == null ? '—' : `${Math.round(v <= 1 ? v * 100 : v)}%`);
const num = (v) => (v == null ? '—' : v);

function byCategory(history = []) {
  const counts = {};
  history.forEach((t) => { counts[t.category] = (counts[t.category] ?? 0) + 1; });
  return Object.entries(counts).map(([id, count]) => ({ name: categoryLabel(id), count }));
}

export default function Dashboard() {
  const { data, error, loading, reload } = useAsync(getStats);
  const chartData = byCategory(data?.history);

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Benchmark overview"
        action={<Link to="/generate"><Button>Generate task</Button></Link>}
      />

      {error && <ErrorBanner message={errorMessage(error)} onRetry={reload} />}

      {loading && (
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {data.source === 'local' && (
            <p className="rounded-md bg-amber-50 p-3 text-sm text-warn">
              The backend has no /stats endpoint yet, so task counts come from tasks generated in this browser. Models and accuracy appear once the backend provides them.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Tasks generated" value={num(data.total_tasks)} />
            <StatCard label="Models tested" value={num(data.models_tested)} />
            <StatCard label="Overall accuracy" value={pct(data.overall_accuracy)} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Tasks by category">
              {chartData.length === 0 ? (
                <EmptyState>No tasks yet. Generate one to see this chart.</EmptyState>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D9DFDA" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#0E6F68" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card title="Recent evaluations">
              {data.recent_evaluations.length === 0 ? (
                <EmptyState>No evaluations yet.</EmptyState>
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {data.recent_evaluations.map((e, i) => (
                    <li key={e.id ?? i} className="flex items-center justify-between gap-3 py-2">
                      <span>
                        <span className="font-medium">{e.model}</span>
                        <span className="text-muted"> on {categoryLabel(e.category)}</span>
                      </span>
                      <span className={e.correct ? 'text-good' : 'text-bad'}>{e.correct ? 'Correct' : 'Incorrect'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
