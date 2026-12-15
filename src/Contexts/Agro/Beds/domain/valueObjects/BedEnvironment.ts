import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';

export const BED_ENVIRONMENTS = ['outdoor', 'greenhouse', 'indoor'] as const;

export type BedEnvironment = (typeof BED_ENVIRONMENTS)[number];

export function assertBedEnvironment(value: string): BedEnvironment {
  return requireOneOf(BED_ENVIRONMENTS, value, 'environment');
}
