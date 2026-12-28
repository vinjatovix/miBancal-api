import { CalendarDate } from '../../../../shared/domain/value-objects/index.js';
import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';

export const HANDOVER_DAY_FIELD = 'handedOverAt';

/** The day must have started somewhere on Earth. */
export const parseHandoverDay = (value: string, now: Date): CalendarDate => {
  const day = CalendarDate.parse(value, HANDOVER_DAY_FIELD);
  if (CalendarDate.latestDayOnEarth(now).isBefore(day)) {
    throw new InvalidArgumentException('A handover cannot be in the future', {
      [HANDOVER_DAY_FIELD]: 'must not be in the future'
    });
  }

  return day;
};
