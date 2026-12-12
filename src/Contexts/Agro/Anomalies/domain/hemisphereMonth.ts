import type { CalendarDate } from '../../../../shared/domain/value-objects/index.js';
import type { Hemisphere } from '../../Locations/domain/entities/types/Hemisphere.js';

const MONTHS_BETWEEN_HEMISPHERES = 6;

const MONTHS_PER_YEAR = 12;

export const monthInOtherHemisphere = (month: number): number =>
  ((month - 1 + MONTHS_BETWEEN_HEMISPHERES) % MONTHS_PER_YEAR) + 1;

export const seasonMonthOf = (
  date: CalendarDate,
  hemisphere: Hemisphere
): number =>
  hemisphere === 'north' ? date.month : monthInOtherHemisphere(date.month);
