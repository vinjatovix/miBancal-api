import { CalendarDate } from '../../../../shared/domain/value-objects/index.js';
import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';

export type GerminationDayField = 'germinatedAt' | 'sownAt';

/** A seed cannot sprout before it is sown, on every path. */
export const assertGerminatedNotBeforeSowing = (
  germinatedAt: CalendarDate | undefined,
  sownAt: CalendarDate,
  field: GerminationDayField = 'germinatedAt'
): void => {
  if (!germinatedAt?.isBefore(sownAt)) return;

  throw new InvalidArgumentException(
    'A crop cannot germinate before it is sown',
    {
      [field]:
        field === 'germinatedAt'
          ? 'must not be earlier than sownAt'
          : 'must not be later than germinatedAt'
    }
  );
};

/** Checked when the day is written: it must have started somewhere on Earth. */
export const assertGerminatedNotInFuture = (
  germinatedAt: CalendarDate,
  at: Date
): void => {
  if (!CalendarDate.latestDayOnEarth(at).isBefore(germinatedAt)) return;

  throw new InvalidArgumentException('A crop cannot germinate in the future', {
    germinatedAt: 'must not be in the future'
  });
};
