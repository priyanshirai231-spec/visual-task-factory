import { NavLink, Outlet } from 'react-router-dom';

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/generate', label: 'Task generator' },
  { to: '/test', label: 'AI testing' },
  { to: '/compare', label: 'Model comparison' },
  { to: '/analytics', label: 'Analytics' },
];

export default function Layout() {
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-line bg-white md:min-h-screen md:w-56 md:shrink-0 md:border-b-0 md:border-r">
        <div className="px-4 py-4 text-lg font-semibold">Visual Task Factory</div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:pb-0" aria-label="Main">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-3 py-2 text-sm ${
                  isActive ? 'bg-brand-soft font-medium text-brand-dark' : 'text-muted hover:bg-paper'
                }`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
