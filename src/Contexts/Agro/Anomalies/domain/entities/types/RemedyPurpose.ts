export const REMEDY_PURPOSES = ['preventive', 'curative'] as const;

export type RemedyPurpose = (typeof REMEDY_PURPOSES)[number];
