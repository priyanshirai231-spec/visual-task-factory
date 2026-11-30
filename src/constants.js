// Edit to match what the backend actually supports.
export const CATEGORIES = [
  { id: 'counting', label: 'Counting', hint: 'How many objects match?' },
  { id: 'spatial', label: 'Spatial relations', hint: 'Left/right, above/below' },
  { id: 'color', label: 'Color & attributes', hint: 'Identify colors and shapes' },
  { id: 'chart', label: 'Chart reading', hint: 'Read values from a chart' },
  { id: 'text', label: 'Text in image', hint: 'Read embedded text' },
];

export const DIFFICULTIES = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

// Fallback model list, used when GET /models is unavailable.
export const MODELS = [
  { id: 'gpt-4o', name: 'GPT-4o' },
  { id: 'claude-sonnet', name: 'Claude Sonnet' },
  { id: 'gemini-pro', name: 'Gemini Pro' },
];

export const categoryLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label ?? id ?? 'Unknown';