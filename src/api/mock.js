// Fake backend for working without FastAPI (VITE_USE_MOCK=true).
import { CATEGORIES, MODELS } from '../constants.js';

const COLORS = ['#dc2626', '#2563eb', '#16a34a', '#ca8a04', '#9333ea'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (n) => Math.floor(Math.random() * n);

export async function mockGenerate({ category, difficulty }) {
  await wait(700);
  const count = { easy: 4, medium: 8, hard: 14 }[difficulty] ?? 6;
  const target = rand(count) + 1;
  const shapes = Array.from({ length: count }, (_, i) => {
    const red = i < target;
    return `<circle cx="${30 + rand(340)}" cy="${30 + rand(240)}" r="${14 + rand(10)}" fill="${red ? COLORS[0] : COLORS[1 + rand(4)]}"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#f8fafc"/>${shapes}</svg>`;
  return {
    task_id: `mock-${Date.now().toString(36)}`,
    category, difficulty,
    image_url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    question: 'How many red circles are in the image?',
    answer: String(target),
  };
}

// Demo model skill per category (made-up numbers for demo mode only).
const SKILL = {
  'gpt-4o': { counting: 0.8, spatial: 0.6, color: 0.9, chart: 0.7, text: 0.85 },
  'claude-sonnet': { counting: 0.75, spatial: 0.7, color: 0.85, chart: 0.8, text: 0.9 },
  'gemini-pro': { counting: 0.6, spatial: 0.45, color: 0.8, chart: 0.65, text: 0.7 },
};
const SPEED = { 'gpt-4o': 1400, 'claude-sonnet': 1100, 'gemini-pro': 900 };

export async function mockEvaluate({ task, model, response }) {
  await wait(900);
  const answer = task.answer ?? '';
  const norm = (s) => String(s).trim().toLowerCase();
  let modelAnswer = response;
  let correct;
  if (response) {
    correct = norm(response) === norm(answer);
  } else {
    correct = Math.random() < (SKILL[model]?.[task.category] ?? 0.6);
    const n = Number(answer);
    modelAnswer = correct ? answer : Number.isFinite(n) ? String(n + (Math.random() < 0.5 ? 1 : -1)) : 'unsure';
  }
  return {
    correct, model_answer: modelAnswer, correct_answer: answer,
    response_time_ms: Math.round((SPEED[model] ?? 1200) * (0.7 + Math.random() * 0.6)),
  };
}

// 60 deterministic sample evaluations so Comparison and Analytics look populated in demo mode.
export function demoEvals() {
  let seed = 7;
  const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out = [];
  MODELS.forEach((m) => {
    CATEGORIES.forEach((c) => {
      for (let i = 0; i < 4; i++) {
        out.push({
          id: `demo-${m.id}-${c.id}-${i}`,
          taskId: `demo-task-${c.id}-${i}`,
          model: m.id,
          category: c.id,
          difficulty: ['easy', 'medium', 'hard'][Math.floor(next() * 3)],
          correct: next() < (SKILL[m.id]?.[c.id] ?? 0.6),
          modelAnswer: null,
          correctAnswer: null,
          responseTimeMs: Math.round((SPEED[m.id] ?? 1200) * (0.7 + next() * 0.6)),
          createdAt: new Date(Date.now() - Math.floor(next() * 6 * 86400000)).toISOString(),
        });
      }
    });
  });
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
