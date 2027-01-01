import { CalendarDate } from '../../../../shared/domain/value-objects/index.js';
import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';

/** The day must have started somewhere on Earth. */
export const parseStartedDay = (
  value: string,
  field: string,
  now: Date
): CalendarDate => {
  const day = CalendarDate.parse(value, field);
  if (CalendarDate.latestDayOnEarth(now).isBefore(day)) {
    throw new InvalidArgumentException(`${field} cannot be in the future`, {
      [field]: 'must not be in the future'
    });
  }

  return day;
};
