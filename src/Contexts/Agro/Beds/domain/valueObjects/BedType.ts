import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';

export const BED_TYPES = [
  'in_ground',
  'raised_bed',
  'container',
  'seedbed'
] as const;

export type BedType = (typeof BED_TYPES)[number];

export function assertBedType(value: string): BedType {
  return requireOneOf(BED_TYPES, value, 'bedType');
}
