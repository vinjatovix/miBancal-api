import type { CalendarDate } from '../../../../shared/domain/value-objects/index.js';
import { parseStartedDay } from './startedDay.js';

export const HANDOVER_DAY_FIELD = 'handedOverAt';

export const parseHandoverDay = (value: string, now: Date): CalendarDate =>
  parseStartedDay(value, HANDOVER_DAY_FIELD, now);
