// Shared views for tasks: the image with evidence boxes drawn over it, certificate chips, and result badges.
import { errorLabel } from '../constants.js';

const BOX = {
  answer: 'border-green-600 bg-green-600/15',
  competitor: 'border-amber-500 bg-amber-500/15',
  legend: 'border-indigo-500 bg-indigo-500/15',
};

export function EvidenceImage({ src, alt, boxes = [], show = false }) {
  if (!src) return <p className="rounded-lg bg-paper p-3 text-sm text-muted">No image in the backend response.</p>;
  return (
    <div className="relative inline-block max-w-full overflow-hidden rounded-lg border border-line bg-white align-top">
      <img src={src} alt={alt} className="block h-auto max-h-[420px] w-auto max-w-full" />
      {show && boxes.map((b, i) => (
        <div
          key={i}
          title={b.label}
          className={`pointer-events-none absolute rounded-sm border-2 ${BOX[b.role] ?? BOX.answer}`}
          style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }}
        />
      ))}
    </div>
  );
}

export function BoxKey() {
  return (
    <p className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border-2 border-green-600 bg-green-600/15 align-middle" />answer evidence</span>
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border-2 border-amber-500 bg-amber-500/15 align-middle" />closest competitor</span>
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border-2 border-indigo-500 bg-indigo-500/15 align-middle" />legend entry</span>
    </p>
  );
}

export function CertificateChips({ task }) {
  const c = task?.certificate, v = task?.verification;
  if (!c && !v) return null;
  const chips = [];
  if (c) {
    chips.push(c.resolvable === false ? ['Evidence insufficient', 'bg-red-50 text-bad'] : ['Evidence sufficient', 'bg-green-50 text-good']);
    if (c.answer_margin_px != null) chips.push([`Answer margin ${Math.round(c.answer_margin_px)} px`, 'bg-paper text-muted']);
    if (c.reading_tolerance_px != null) chips.push([`Tolerance ±${Math.round(c.reading_tolerance_px)} px`, 'bg-paper text-muted']);
    if (c.label_occlusion_pct != null) chips.push([`Label occlusion ${c.label_occlusion_pct}%`, 'bg-paper text-muted']);
  }
  if (v) chips.push(v.ok ? ['Independent check agrees', 'bg-green-50 text-good'] : ['Independent check disagrees: quarantine', 'bg-red-50 text-bad']);
  return (
    <div className="mt-3 flex flex-wrap gap-2 text-xs">
      {chips.map(([text, cls]) => <span key={text} className={`rounded-md px-2 py-1 ${cls}`}>{text}</span>)}
    </div>
  );
}

export function Verdict({ run }) {
  if (!run) return <span className="text-muted">—</span>;
  return (
    <span className={run.correct ? 'font-medium text-good' : 'font-medium text-bad'}>
      {run.correct ? '✓ Correct' : `✗ ${run.errorCategory ? errorLabel(run.errorCategory) : 'Incorrect'}`}
    </span>
  );
}
