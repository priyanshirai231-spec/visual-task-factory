import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { API_URL, USE_MOCK, ping } from '../api/client.js';
import { resetDemoData } from '../api/factory.js';
import { Button } from './ui.jsx';

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/generate', label: 'Task generator' },
  { to: '/twins', label: 'Twin tasks' },
  { to: '/test', label: 'AI testing' },
  { to: '/results', label: 'Results' },
  { to: '/analytics', label: 'Evaluation log' },
];

function useBackendStatus() {
  const [online, setOnline] = useState(null);
  const check = useCallback(() => { ping().then(setOnline); }, []);
  useEffect(() => {
    if (USE_MOCK) return undefined;
    check();
    const id = setInterval(check, 10000);
    return () => clearInterval(id);
  }, [check]);
  return [online, check];
}

export default function Layout() {
  const [online, recheck] = useBackendStatus();

  function handleResetDemo() {
    if (!window.confirm('Reset this browser’s demo data and reload the showcase? Backend data will not be changed.')) return;
    resetDemoData();
    window.location.reload();
  }

  return (
    <div className="min-h-screen md:flex">
      <aside className="bg-ink text-white md:min-h-screen md:w-60 md:shrink-0">
        <div className="flex items-center gap-3 px-4 py-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-lg font-bold" aria-hidden="true">V</span>
          <span className="leading-tight"><span className="block text-base font-semibold">Visual Task Factory</span><span className="block text-xs text-white/60">Verified visual benchmarks</span></span>
        </div>
        {USE_MOCK && (
          <div className="px-4 pb-3">
            <Button variant="secondary" className="w-full" onClick={handleResetDemo}>Reset demo</Button>
          </div>
        )}
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:pb-0" aria-label="Main">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors ${
                  isActive ? 'bg-white/15 font-medium text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        {online === false && !USE_MOCK && (
          <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-bad/30 bg-red-50 p-3 text-sm text-bad">
            <span>The backend at {API_URL} is unreachable. Start it, or set VITE_API_URL to the right address.</span>
            <Button variant="secondary" onClick={recheck}>Retry</Button>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  );
}
