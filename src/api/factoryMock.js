// Demo-mode engine. Runs entirely in the browser so the whole product can be shown without a backend.
// - Charts are drawn as SVG, so every mark's position is known exactly (evidence boxes for free).
// - verifyTask() re-reads the answer from the rendered SVG geometry only (a second, independent path),
//   and runMutationTest() proves that path catches wrong reference answers.
// - simulateModel() produces SIMULATED model answers. They are NOT real model results.

export const LETTERS = 'ABCDEFGHIJ'.split('');
const PALETTE = [
  { name: 'teal', hex: '#0E6F68' },
  { name: 'orange', hex: '#E08A1E' },
  { name: 'indigo', hex: '#4F5BD5' },
  { name: 'rose', hex: '#C2456B' },
];
const TITLES = [
  'Weekly ER admissions by ward', 'Defect count by production line', 'Patient wait time (min) by clinic',
  'Server load (%) by region', 'Open tickets by team', 'Batch yield (%) by reactor',
];
const DIFF = {
  easy: { n: 4, gap: 20, series: 2, groups: 3, labels: true, tol: 4 },
  medium: { n: 6, gap: 10, series: 3, groups: 4, labels: false, tol: 3 },
  hard: { n: 8, gap: 5, series: 4, groups: 5, labels: false, tol: 3 },
};

const W = 640, H = 400, ML = 56, MR = 24, PW = 560, BASE = 352, PXU = 3;

// ---------- seeded randomness ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
function shuffle(r, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function pickDistinct(r, count, lo, hi, sep = 3) {
  for (const s of [sep, 1]) {
    const out = [];
    for (const v of shuffle(r, Array.from({ length: hi - lo + 1 }, (_, i) => lo + i))) {
      if (out.length === count) break;
      if (out.every((u) => Math.abs(u - v) >= s)) out.push(v);
    }
    if (out.length === count) return out;
  }
  throw new Error('value range too small');
}

// ---------- rendering ----------
const f = (n) => Number(n).toFixed(2);

function renderChart({ title, labels, series, showValues }) {
  const n = labels.length, s = series.length;
  const slot = PW / n, groupW = slot * (s === 1 ? 0.6 : 0.72), bw = groupW / s;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">`,
    `<rect width="${W}" height="${H}" fill="#FFFFFF"/>`,
    `<text class="title" x="${ML}" y="22" font-size="14" font-weight="600" fill="#1F2A27">${title}</text>`];
  for (const v of [0, 25, 50, 75, 100]) {
    const y = BASE - v * PXU;
    out.push(`<line class="grid" x1="${ML}" x2="${W - MR}" y1="${f(y)}" y2="${f(y)}" stroke="#D9DFDA" stroke-width="1"/>`);
    out.push(`<text class="ytick" x="${ML - 8}" y="${f(y + 4)}" text-anchor="end" font-size="11" fill="#5B6761">${v}</text>`);
  }
  const bars = [], legend = [];
  labels.forEach((label, i) => {
    const gx = ML + i * slot + (slot - groupW) / 2;
    series.forEach((ser, k) => {
      const v = ser.values[i], h = v * PXU, x = gx + k * bw, y = BASE - h;
      const w = bw - (s > 1 ? 2 : 0);
      out.push(`<rect class="bar" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${ser.color}"/>`);
      bars.push({ label, series: ser.name, x, y, w, h });
      if (showValues && s === 1) out.push(`<text class="vlabel" x="${f(x + bw / 2)}" y="${f(y - 5)}" text-anchor="middle" font-size="11" fill="#1F2A27">${v}</text>`);
    });
    out.push(`<text class="xlabel" x="${f(gx + groupW / 2)}" y="${BASE + 20}" text-anchor="middle" font-size="13" fill="#1F2A27">${label}</text>`);
  });
  if (s > 1) {
    let lx = W - MR - series.length * 78;
    series.forEach((ser) => {
      out.push(`<rect class="legend" x="${lx}" y="30" width="10" height="10" fill="${ser.color}"/>`);
      out.push(`<text class="legtext" x="${lx + 15}" y="39" font-size="11" fill="#1F2A27">${ser.name}</text>`);
      legend.push({ name: ser.name, x: lx, y: 30, w: 10, h: 10 });
      lx += 78;
    });
  }
  out.push('</svg>');
  return { svg: out.join(''), geom: { bars, legend } };
}

// ---------- scenes: one per question family ----------
function sceneExtremum(r, d) {
  const mode = r() < 0.5 ? 'max' : 'min';
  let ext, second, others;
  if (mode === 'max') { ext = int(r, 62, 95); second = ext - d.gap; others = pickDistinct(r, d.n - 2, 8, second - 3); }
  else { ext = int(r, 6, 28); second = ext + d.gap; others = pickDistinct(r, d.n - 2, second + 3, 96); }
  const vals = shuffle(r, [ext, second, ...others]);
  const labels = LETTERS.slice(0, d.n);
  const ti = vals.indexOf(ext), ri = vals.indexOf(second);
  return {
    category: 'chart', labels, series: [{ name: null, color: PALETTE[0].hex, values: vals }],
    question: `Which bar is the ${mode === 'max' ? 'tallest' : 'shortest'}?`,
    answerType: 'choice', answerValue: labels[ti], tolerance: 0,
    meta: { type: 'extremum', mode, target: labels[ti], runner: labels[ri], ti, ri },
    evidence: [{ label: labels[ti], role: 'answer' }, { label: labels[ri], role: 'competitor' }],
    marginPx: d.gap * PXU,
  };
}
function twinExtremum(s) {
  const vals = [...s.series[0].values]; const { ti, ri } = s.meta;
  [vals[ti], vals[ri]] = [vals[ri], vals[ti]];
  return {
    ...s, series: [{ ...s.series[0], values: vals }], answerValue: s.meta.runner,
    change: `Bars ${s.meta.target} and ${s.meta.runner} swapped heights`,
    meta: { ...s.meta, target: s.meta.runner, runner: s.meta.target, ti: ri, ri: ti },
    evidence: [{ label: s.meta.runner, role: 'answer' }, { label: s.meta.target, role: 'competitor' }],
  };
}

function sceneValue(r, d) {
  const labels = LETTERS.slice(0, d.n), vals = pickDistinct(r, d.n, 8, 96, 4);
  const ti = int(r, 0, d.n - 1);
  return {
    category: 'value', labels, series: [{ name: null, color: PALETTE[0].hex, values: vals }],
    question: `What is the value of bar ${labels[ti]}?`, answerType: 'number', answerValue: vals[ti], tolerance: d.tol,
    meta: { type: 'value', target: labels[ti], ti },
    evidence: [{ label: labels[ti], role: 'answer' }], marginPx: null,
  };
}
function twinValue(s, r) {
  const vals = [...s.series[0].values], v = vals[s.meta.ti];
  const nv = v > 50 ? v - int(r, 16, 28) : v + int(r, 16, 28);
  vals[s.meta.ti] = Math.max(6, Math.min(97, nv));
  return { ...s, series: [{ ...s.series[0], values: vals }], answerValue: vals[s.meta.ti], change: `Bar ${s.meta.target} changed from ${v} to ${vals[s.meta.ti]}` };
}

function sceneComparison(r, d) {
  const labels = LETTERS.slice(0, d.n), vals = pickDistinct(r, d.n, 8, 96, 4);
  const [xi, yi] = shuffle(r, labels.map((_, i) => i)).slice(0, 2);
  if (vals[xi] < vals[yi]) [vals[xi], vals[yi]] = [vals[yi], vals[xi]];
  return {
    category: 'comparison', labels, series: [{ name: null, color: PALETTE[0].hex, values: vals }],
    question: `What is the value of bar ${labels[xi]} minus the value of bar ${labels[yi]}?`,
    answerType: 'number', answerValue: vals[xi] - vals[yi], tolerance: d.tol + 1,
    meta: { type: 'comparison', x: labels[xi], y: labels[yi], xi, yi },
    evidence: [{ label: labels[xi], role: 'answer' }, { label: labels[yi], role: 'answer' }], marginPx: null,
  };
}
function twinComparison(s) {
  const vals = [...s.series[0].values]; const { xi, yi } = s.meta;
  [vals[xi], vals[yi]] = [vals[yi], vals[xi]];
  return { ...s, series: [{ ...s.series[0], values: vals }], answerValue: vals[xi] - vals[yi], change: `Bars ${s.meta.x} and ${s.meta.y} swapped heights` };
}

function sceneLegend(r, d) {
  const labels = LETTERS.slice(0, d.groups), cols = PALETTE.slice(0, d.series);
  const series = cols.map((c) => ({ name: c.name, color: c.hex, values: [] }));
  for (let g = 0; g < d.groups; g += 1) pickDistinct(r, d.series, 10, 95, 6).forEach((v, k) => series[k].values.push(v));
  const gi = int(r, 0, d.groups - 1), ki = int(r, 0, d.series - 1);
  return {
    category: 'legend', labels, series,
    question: `What is the value of the ${cols[ki].name} series in group ${labels[gi]}?`,
    answerType: 'number', answerValue: series[ki].values[gi], tolerance: d.tol + 1,
    meta: { type: 'legend', group: labels[gi], series: cols[ki].name, gi, ki },
    evidence: [{ label: labels[gi], series: cols[ki].name, role: 'answer' }, { legend: cols[ki].name, role: 'legend' }], marginPx: null,
  };
}
function twinLegend(s, r) {
  const { gi, ki } = s.meta;
  const oi = pick(r, s.series.map((_, k) => k).filter((k) => k !== ki));
  const series = s.series.map((x) => ({ ...x, values: [...x.values] }));
  const before = series[ki].values[gi];
  [series[ki].values[gi], series[oi].values[gi]] = [series[oi].values[gi], series[ki].values[gi]];
  if (Math.abs(series[ki].values[gi] - series[oi].values[gi]) < 12) {
    series[oi].values[gi] = Math.max(8, Math.min(96, series[ki].values[gi] + (series[ki].values[gi] > 50 ? -20 : 20)));
  }
  return { ...s, series, answerValue: series[ki].values[gi], change: `The ${series[ki].name} bar in group ${s.meta.group} changed from ${before} to ${series[ki].values[gi]}` };
}

function sceneAbstain(r, d) {
  const labels = LETTERS.slice(0, d.n), vals = pickDistinct(r, d.n + 1, 8, 96, 4);
  const missing = LETTERS[d.n];
  return {
    category: 'abstain', labels, series: [{ name: null, color: PALETTE[0].hex, values: vals.slice(0, d.n) }],
    question: `What is the value of bar ${missing}?`, answerType: 'abstain', answerValue: 'ABSTAIN', tolerance: 0,
    meta: { type: 'abstain', target: missing, hiddenValue: vals[d.n] },
    evidence: [], marginPx: null,
  };
}
function twinAbstain(s) {
  return {
    ...s, labels: [...s.labels, s.meta.target],
    series: [{ ...s.series[0], values: [...s.series[0].values, s.meta.hiddenValue] }],
    answerType: 'number', answerValue: s.meta.hiddenValue, tolerance: 4,
    change: `Bar ${s.meta.target} was added to the chart, so the question is now answerable`,
    evidence: [{ label: s.meta.target, role: 'answer' }],
  };
}

const SCENES = {
  chart: [sceneExtremum, twinExtremum], value: [sceneValue, twinValue], comparison: [sceneComparison, twinComparison],
  legend: [sceneLegend, twinLegend], abstain: [sceneAbstain, twinAbstain],
};

function colorDistance(a, b) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return Math.round(Math.sqrt(x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0)));
}

function displayAnswer(s) {
  if (s.answerType === 'abstain') return 'Cannot be determined';
  return String(s.answerValue);
}

function finishTask(scene, { id, pairId, role, difficulty, seed, title }) {
  const d = DIFF[difficulty];
  const showValues = scene.category === 'value' && d.labels;
  const { svg, geom } = renderChart({ title, labels: scene.labels, series: scene.series, showValues });
  const boxes = scene.evidence.map((e) => {
    if (e.legend) { const g = geom.legend.find((l) => l.name === e.legend); return g && { ...g, role: e.role, label: `${e.legend} legend` }; }
    const g = geom.bars.find((b) => b.label === e.label && (e.series == null || b.series === e.series));
    return g && { ...g, role: e.role, label: `bar ${e.label}` };
  }).filter(Boolean).map((g) => ({ x: (g.x - 3) / W, y: (g.y - 3) / H, w: (g.w + 6) / W, h: (g.h + 6) / H, role: g.role, label: g.label }));
  const tolPx = scene.tolerance * PXU;
  const certificate = {
    answer_margin_px: scene.marginPx,
    reading_tolerance_px: scene.answerType === 'number' ? tolPx : null,
    label_occlusion_pct: 0,
    value_labels_shown: showValues,
    legend_color_distance: scene.series.length > 1
      ? Math.min(...scene.series.flatMap((a, i) => scene.series.slice(i + 1).map((b) => colorDistance(a.color, b.color)))) : null,
    resolvable: scene.answerType === 'abstain' ? true : (scene.marginPx != null ? scene.marginPx >= 8 : tolPx >= 6),
  };
  const task = {
    id, pairId, role, seed, category: scene.category, difficulty, question: scene.question,
    answerType: scene.answerType, answerValue: scene.answerValue, answer: displayAnswer(scene), tolerance: scene.tolerance,
    imageSrc: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    evidenceBoxes: boxes, certificate, meta: scene.meta, source: 'demo', changeNote: scene.change ?? null,
  };
  task.verification = verifyTask(task);
  return task;
}

export function makePair({ category = 'chart', difficulty = 'medium', seed } = {}) {
  const diff = DIFF[difficulty] ? difficulty : 'medium';
  const cat = SCENES[category] ? category : 'chart';
  const sd = seed ?? Math.floor(Math.random() * 2 ** 31);
  const r = rng(sd ^ hash(`${cat}:${diff}`));
  const d = DIFF[diff];
  const title = pick(r, TITLES);
  const [make, twin] = SCENES[cat];
  const original = make(r, d);
  const twinScene = twin(original, r);
  const pairId = `pair-${sd.toString(36)}`;
  const common = { pairId, difficulty: diff, seed: sd, title };
  return {
    pairId,
    original: finishTask(original, { ...common, id: `demo-${sd.toString(36)}-o`, role: 'original' }),
    twin: finishTask(twinScene, { ...common, id: `demo-${sd.toString(36)}-t`, role: 'twin' }),
  };
}

// ---------- independent verification (reads geometry from the rendered SVG only) ----------
export function decodeSvg(src) { return decodeURIComponent(src.slice(src.indexOf(',') + 1)); }

export function recoverTable(svg) {
  const tags = [];
  for (const m of svg.matchAll(/<(rect|line|text)\s+([^>]*?)\s*(?:\/>|>([^<]*)<\/text>)/g)) {
    const attrs = {};
    for (const a of m[2].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    tags.push({ tag: m[1], attrs, text: m[3] });
  }
  const of = (cls) => tags.filter((t) => t.attrs.class === cls);
  const grid = of('grid').map((t) => +t.attrs.y1), ticks = of('ytick').map((t) => +t.text);
  const y0 = grid[ticks.indexOf(0)], y100 = grid[ticks.indexOf(100)];
  const toVal = (y) => ((y0 - y) / (y0 - y100)) * 100;
  const xl = of('xlabel').map((t) => ({ label: t.text, cx: +t.attrs.x }));
  const legTexts = of('legtext');
  const lg = of('legend').map((t, i) => ({ hex: t.attrs.fill, name: legTexts[i]?.text }));
  const table = {};
  for (const b of of('bar')) {
    const cx = +b.attrs.x + +b.attrs.width / 2;
    const label = xl.reduce((best, c) => (Math.abs(c.cx - cx) < Math.abs(best.cx - cx) ? c : best)).label;
    const ser = lg.find((l) => l.hex === b.attrs.fill)?.name ?? '_';
    (table[label] ??= {})[ser] = Math.round(toVal(+b.attrs.y));
  }
  return table;
}

export function deriveAnswer(meta, table) {
  switch (meta.type) {
    case 'extremum': {
      const e = Object.entries(table).map(([l, o]) => [l, o._]);
      return e.reduce((a, b) => ((meta.mode === 'max' ? b[1] > a[1] : b[1] < a[1]) ? b : a))[0];
    }
    case 'value': return table[meta.target]?._;
    case 'comparison': return table[meta.x]._ - table[meta.y]._;
    case 'legend': return table[meta.group]?.[meta.series];
    case 'abstain': return table[meta.target] ? table[meta.target]._ : 'ABSTAIN';
    default: return undefined;
  }
}

function answersAgree(task, claimed, recovered) {
  if (task.answerType === 'choice') return claimed === recovered;
  if (task.answerType === 'abstain') return claimed === 'ABSTAIN' && recovered === 'ABSTAIN';
  return typeof claimed === 'number' && typeof recovered === 'number' && Math.abs(claimed - recovered) <= 0.6;
}

export function verifyTask(task, claimed = task.answerValue) {
  const recovered = deriveAnswer(task.meta, recoverTable(decodeSvg(task.imageSrc)));
  return { ok: answersAgree(task, claimed, recovered), recovered };
}

export function runMutationTest(tasks) {
  let caught = 0;
  for (const t of tasks) {
    let wrong;
    if (t.answerType === 'choice') wrong = LETTERS.find((l) => l !== t.answerValue);
    else if (t.answerType === 'abstain') wrong = 42;
    else wrong = t.answerValue + 7;
    if (!verifyTask(t, wrong).ok) caught += 1;
  }
  return { injected: tasks.length, caught };
}

// ---------- answer parsing and checking ----------
export function parseAnswer(raw) {
  const s = String(raw ?? '').replace(/\u2212/g, '-').trim();
  if (/cannot|can't|can not|unable|not (shown|visible|present|determin|possible|in the (chart|image))|no such bar|unanswerable|n\/a/i.test(s)) return { kind: 'abstain' };
  const up = s.toUpperCase();
  const letter = up.match(/^\(?([A-J])\)?(?![A-Z])/) || up.match(/\b(?:BAR|ANSWER IS|IS|:)\s*\(?([A-J])\)?(?![A-Z])/);
  const num = s.match(/-?\d+(?:\.\d+)?/);
  if (letter && !(num && s.indexOf(num[0]) < up.indexOf(letter[1]))) return { kind: 'letter', value: letter[1] };
  if (num) return { kind: 'number', value: parseFloat(num[0]) };
  return { kind: 'none' };
}

export function checkAnswer(task, raw) {
  const p = parseAnswer(raw);
  if (task.answerType === 'abstain') return p.kind === 'abstain';
  if (task.answerType === 'choice') return p.kind === 'letter' && p.value === task.answerValue;
  return p.kind === 'number' && Math.abs(p.value - task.answerValue) <= task.tolerance;
}

export function classifyError(task, raw) {
  const p = parseAnswer(raw), m = task.meta;
  if (p.kind === 'none') return 'unparsed';
  if (task.answerType === 'abstain') return 'hallucinated_value';
  if (p.kind === 'abstain') return 'over_abstention';
  if (task.answerType === 'choice') return p.kind === 'letter' && p.value === m.runner ? 'near_miss_neighbor' : 'misread';
  if (p.kind !== 'number') return 'unparsed';
  const table = recoverTable(decodeSvg(task.imageSrc)), tol = task.tolerance;
  if (m.type === 'legend') {
    const others = Object.entries(table[m.group] ?? {}).filter(([k]) => k !== m.series).map(([, v]) => v);
    return others.some((v) => Math.abs(v - p.value) <= tol) ? 'wrong_legend_binding' : 'axis_misread';
  }
  if (m.type === 'comparison') {
    if (Math.abs(p.value + task.answerValue) <= tol) return 'sign_error';
    if ([table[m.x]._, table[m.y]._].some((v) => Math.abs(v - p.value) <= tol)) return 'arithmetic_slip';
    return 'axis_misread';
  }
  const others = Object.entries(table).filter(([l]) => l !== m.target).map(([, o]) => o._);
  return others.some((v) => Math.abs(v - p.value) <= tol) ? 'wrong_bar' : 'axis_misread';
}

// ---------- SIMULATED models (demo only) ----------
const SKILL = {
  'gpt-4o': { chart: 0.93, value: 0.82, comparison: 0.7, legend: 0.72, abstain: 0.55, lazy: 0.12 },
  'claude-sonnet': { chart: 0.92, value: 0.84, comparison: 0.76, legend: 0.8, abstain: 0.8, lazy: 0.06 },
  'gemini-pro': { chart: 0.88, value: 0.78, comparison: 0.62, legend: 0.6, abstain: 0.5, lazy: 0.2 },
};
const PENALTY = { easy: 0, medium: -0.07, hard: -0.18 };
const CHANCE = { chart: 0.15, value: 0.04, comparison: 0.03, legend: 0.05 };

function wrongAnswer(task, r) {
  const m = task.meta, table = recoverTable(decodeSvg(task.imageSrc)), t = task.tolerance;
  const off = () => task.answerValue + (r() < 0.5 ? -1 : 1) * int(r, t + 6, t + 22);
  if (task.answerType === 'abstain') return String(int(r, 12, 90));
  if (m.type === 'abstain') return 'Cannot be determined.';
  if (task.answerType === 'choice') {
    const pool = Object.keys(table).filter((l) => l !== task.answerValue);
    return r() < 0.6 ? m.runner : pick(r, pool);
  }
  if (m.type === 'legend') {
    const others = Object.entries(table[m.group]).filter(([k]) => k !== m.series).map(([, v]) => v);
    return String(r() < 0.7 ? pick(r, others) : off());
  }
  if (m.type === 'comparison') {
    const x = r();
    return String(x < 0.4 ? -task.answerValue : x < 0.7 ? table[m.x]._ : off());
  }
  const others = Object.entries(table).filter(([l]) => l !== m.target).map(([, o]) => o._);
  return String(r() < 0.5 ? pick(r, others) : off());
}

export function simulateModel({ task, model, blind = false, priorAnswer = null }) {
  const sk = SKILL[model] ?? { chart: 0.75, value: 0.7, comparison: 0.6, legend: 0.6, abstain: 0.6, lazy: 0.1 };
  const r = rng(hash(`${task.id}|${model}|${blind}`));
  const latencyMs = int(r, 700, 3400);
  if (blind && task.category === 'abstain') {
    throw new Error('The blind test does not apply to unanswerable questions: with the image removed, the correct answer is still derivable from the question alone.');
  }
  let answer;
  if (blind) {
    const chance = CHANCE[task.category] ?? 0.05;
    answer = r() < chance ? String(task.answerValue) : wrongAnswer(task, r);
  } else if (priorAnswer != null && task.role === 'twin' && r() < sk.lazy) {
    answer = priorAnswer; // answers from habit instead of re-reading the image
  } else {
    const p = Math.max(0.05, Math.min(0.98, (sk[task.category] ?? 0.7) + (PENALTY[task.difficulty] ?? 0)));
    if (r() < p) {
      if (task.answerType === 'abstain') answer = 'Cannot be determined.';
      else if (task.answerType === 'choice') answer = task.answerValue;
      else answer = String(task.answerValue + int(r, -Math.floor(task.tolerance / 2), Math.floor(task.tolerance / 2)));
    } else answer = wrongAnswer(task, r);
  }
  return { modelAnswer: answer, latencyMs };
}
