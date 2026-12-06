import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { PageHeader, Card, StatCard, Button, ErrorBanner, Skeleton, EmptyState } from '../components/ui.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getRecentTasks, getStats } from '../api/tasks.js';
import { byCategory, fmtPct } from '../api/analysis.js';
import { errorMessage } from '../api/client.js';
import { categoryLabel } from '../constants.js';

const num = (v) => (v == null ? '—' : v);

export default function Dashboard() {
  const { data, error, loading, reload } = useAsync(getStats);
  const tasksQ = useAsync(() => getRecentTasks(8));
  const chartData = data ? byCategory(data.evals).map((c) => ({ name: c.label, accuracy: Math.round(c.accuracy) })) : [];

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
        <div className="space-y-8">

          <div className="grid gap-5 sm:grid-cols-3">
            <StatCard label="Tasks generated" value={num(data.total_tasks)} />
            <StatCard label="Models tested" value={num(data.models_tested)} />
            <StatCard label="Overall accuracy" value={fmtPct(data.overall_accuracy)} />
          </div>

          <Card title="Recent generated tasks">
            {tasksQ.error ? (
              <ErrorBanner message={errorMessage(tasksQ.error)} onRetry={tasksQ.refetch} />
            ) : tasksQ.loading ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56" />)}
              </div>
            ) : tasksQ.data?.tasks.length ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {tasksQ.data.tasks.map((task) => (
                  <article key={task.id} className="overflow-hidden rounded-lg border border-line">
                    {task.imageSrc ? (
                      <img src={task.imageSrc} alt={`Chart for ${task.question}`} className="h-40 w-full bg-white object-contain p-2" />
                    ) : (
                      <div className="flex h-40 items-center justify-center bg-paper text-sm text-muted">Chart unavailable</div>
                    )}
                    <div className="space-y-1 p-3">
                      <p className="text-xs text-muted">{categoryLabel(task.category)} · {task.difficulty}</p>
                      <p className="line-clamp-3 text-sm font-medium">{task.question}</p>
                      {task.chartType && <p className="text-xs capitalize text-muted">{task.chartType.replaceAll('_', ' ')}</p>}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState>No tasks generated yet. <Link to="/generate" className="text-brand underline">Generate one</Link> to see it here.</EmptyState>
            )}
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Accuracy by category">
              {chartData.length === 0 ? (
                <EmptyState>No evaluations yet. <Link to="/test" className="text-brand underline">Test a model</Link> to fill this chart.</EmptyState>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D9DFDA" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(v) => `${v}%`} />
                      <Bar dataKey="accuracy" fill="#0E6F68" radius={[4, 4, 0, 0]} />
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
                  {data.recent_evaluations.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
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
