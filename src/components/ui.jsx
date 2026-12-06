export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ title, children, className = '' }) {
  return (
    <section className={`rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(23,38,43,0.05)] md:p-6 ${className}`}>
      {title && <h2 className="mb-4 text-base font-semibold leading-snug text-ink">{title}</h2>}
      {children}
    </section>
  );
}

export function StatCard({ label, value, note }) {
  return (
    <div className="rounded-xl border border-line border-t-2 border-t-brand bg-white p-5 shadow-[0_1px_2px_rgba(23,38,43,0.05)]">
      <div className="text-[13px] font-medium text-muted">{label}</div>
      <div className="mt-2 text-3xl font-semibold leading-none tracking-tight tabular-nums text-ink">{value}</div>
      {note && <div className="mt-2 text-xs leading-snug text-muted">{note}</div>}
    </div>
  );
}

export function Button({ variant = 'primary', className = '', ...props }) {
  const styles = {
    primary: 'bg-brand text-white hover:bg-brand-dark disabled:opacity-50',
    secondary: 'border border-line bg-white text-ink hover:bg-paper disabled:opacity-50',
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition-colors disabled:cursor-not-allowed ${styles[variant]} ${className}`}
      {...props}
    />
  );
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-bad/30 bg-red-50 p-3 text-sm text-bad">
      <span>{message}</span>
      {onRetry && <Button variant="secondary" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-lg bg-line/60 ${className}`} />;
}

export function EmptyState({ children }) {
  return <p className="rounded-lg border border-dashed border-line bg-paper/50 px-6 py-8 text-center text-sm text-muted">{children}</p>;
}
