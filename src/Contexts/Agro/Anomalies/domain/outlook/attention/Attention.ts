export const ATTENTION_LEVELS = ['now', 'soon', 'watch', 'none'] as const;

export type Attention = (typeof ATTENTION_LEVELS)[number];

const urgencyRank = (level: Attention): number =>
  ATTENTION_LEVELS.indexOf(level);

export const mostUrgent = (levels: readonly Attention[]): Attention =>
  levels.reduce<Attention>(
    (current, level) =>
      urgencyRank(level) < urgencyRank(current) ? level : current,
    'none'
  );
