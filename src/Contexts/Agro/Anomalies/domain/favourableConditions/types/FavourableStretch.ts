import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';

export type StretchTiming = 'ended' | 'underWay' | 'expected';

export type FavourableStretch = {
  readonly firstDay: CalendarDate;
  readonly requirementMetOn: CalendarDate;
  readonly lastDay: CalendarDate;
  readonly timing: StretchTiming;
};

export type FavourableStretchPrimitives = {
  firstDay: string;
  requirementMetOn: string;
  lastDay: string;
  timing: StretchTiming;
};
