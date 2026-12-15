export const EMERGENCE_POINTS = ['start', 'peak', 'end'] as const;

export type EmergencePoint = (typeof EMERGENCE_POINTS)[number];
