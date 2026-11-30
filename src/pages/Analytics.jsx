import { summarize, byModel, fmtPct, fmtMs, downloadCsv } from '../api/analysis.js';

export default function Analytics({ evals = [] }) {
  const stats = summarize(evals);
  const models = byModel(evals);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Analytics & Model Comparison</h1>
          <p className="text-sm text-gray-500">
            Overview of evaluation accuracy, response times, and model performance.
          </p>
        </div>
        <button
          onClick={() => downloadCsv(evals)}
          disabled={!evals.length}
          className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg disabled:opacity-50"
        >
          Export CSV
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 border rounded-lg">
          <div className="text-sm text-gray-500">Total Evaluations</div>
          <div className="text-2xl font-semibold mt-1">{stats.total}</div>
        </div>
        <div className="p-4 border rounded-lg">
          <div className="text-sm text-gray-500">Overall Accuracy</div>
          <div className="text-2xl font-semibold mt-1">{fmtPct(stats.accuracy)}</div>
        </div>
        <div className="p-4 border rounded-lg">
          <div className="text-sm text-gray-500">Avg Response Time</div>
          <div className="text-2xl font-semibold mt-1">{fmtMs(stats.avgMs)}</div>
        </div>
      </div>

      {/* Model Comparison Table */}
      <div className="border rounded-lg overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="p-3 font-medium">Model</th>
              <th className="p-3 font-medium">Total</th>
              <th className="p-3 font-medium">Accuracy</th>
              <th className="p-3 font-medium">Avg Time</th>
            </tr>
          </thead>
          <tbody>
            {models.length === 0 ? (
              <tr>
                <td colSpan="4" className="p-6 text-center text-gray-500">
                  No evaluation data yet. Run a test to see analytics here.
                </td>
              </tr>
            ) : (
              models.map((m) => (
                <tr key={m.model} className="border-b last:border-0">
                  <td className="p-3 font-medium">{m.model}</td>
                  <td className="p-3">{m.total}</td>
                  <td className="p-3">{fmtPct(m.accuracy)}</td>
                  <td className="p-3">{fmtMs(m.avgMs)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}