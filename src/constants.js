// Legacy question families used by mock mode; backend-supported reasoning types come from /capabilities.
export const CATEGORIES = [
  { id: 'chart', label: 'Tallest / shortest bar', hint: 'Which bar is the tallest or the shortest?' },
  { id: 'value', label: 'Value reading', hint: 'Read the value of a named bar off the axis' },
  { id: 'comparison', label: 'Two-bar arithmetic', hint: 'Value of one bar minus another (read, then compute)' },
  { id: 'legend', label: 'Legend binding', hint: 'Match a legend colour to its bar in a grouped chart' },
  { id: 'abstain', label: 'Unanswerable', hint: 'The asked-about data is not shown; the right answer is to say so' },
];

export const REASONING_TYPES = [
  { id: 'extremum_localization', label: 'Extremum & localization', hint: 'Find the highest or lowest category in a chart.' },
  { id: 'cross_category_delta', label: 'Cross-category delta', hint: 'Compare chart values and calculate a difference.' },
  { id: 'trend_slope', label: 'Trend & slope inference', hint: 'Identify the steepest increase between adjacent categories.' },
  { id: 'proportional_aggregation', label: 'Proportional aggregation', hint: 'Calculate a combined share of the total.' },
  { id: 'threshold_filtering', label: 'Threshold filtering', hint: 'Count values that exceed a stated threshold.' },
  { id: 'multi_hop_intersection', label: 'Multi-hop intersection', hint: 'Find one series peak, then read another series at that category.' },
];

export const CHART_TYPES = [
  { id: 'bar', label: 'Bar' },
  { id: 'grouped_bar', label: 'Grouped bar' },
  { id: 'line', label: 'Line' },
  { id: 'multi_line', label: 'Multi-line' },
  { id: 'pie', label: 'Pie' },
  { id: 'scatter', label: 'Scatter' },
  { id: 'stacked_bar', label: 'Stacked bar' },
];

export const CHARTS_BY_REASONING = {
  extremum_localization: ['bar', 'pie', 'line', 'scatter'],
  cross_category_delta: ['bar', 'grouped_bar', 'line'],
  trend_slope: ['line', 'multi_line'],
  proportional_aggregation: ['pie', 'stacked_bar'],
  threshold_filtering: ['bar', 'scatter', 'line'],
  multi_hop_intersection: ['grouped_bar', 'multi_line'],
};

export const DIFFICULTIES = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

// Mock model labels and display names; configured backend model IDs come from /capabilities.
export const MODELS = [
  { id: 'gpt-4o', name: 'GPT-4o' },
  { id: 'claude-sonnet', name: 'Claude Sonnet' },
  { id: 'gemini-pro', name: 'Gemini Pro' },
];

// Why a model was wrong, derived by matching its answer against the known distractors.
export const ERROR_LABELS = {
  near_miss_neighbor: 'Picked the runner-up',
  wrong_bar: 'Read the wrong bar',
  wrong_legend_binding: 'Wrong legend binding',
  sign_error: 'Sign / order error',
  arithmetic_slip: 'Arithmetic slip',
  axis_misread: 'Axis misread',
  hallucinated_value: 'Invented a value that is not shown',
  over_abstention: 'Refused an answerable question',
  misread: 'Misread',
  unparsed: 'Unparseable answer',
};

export const categoryLabel = (id) => [...CATEGORIES, ...REASONING_TYPES].find((c) => c.id === id)?.label ?? id ?? 'Unknown';
export const modelName = (id) => MODELS.find((m) => m.id === id)?.name ?? id;
export const errorLabel = (id) => ERROR_LABELS[id] ?? id ?? '—';
