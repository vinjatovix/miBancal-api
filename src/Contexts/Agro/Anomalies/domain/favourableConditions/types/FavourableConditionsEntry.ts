import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { DayState } from './DayState.js';
import type { FavourableConditionsCategory } from './FavourableConditionsView.js';
import type {
  FavourableStretch,
  FavourableStretchPrimitives
} from './FavourableStretch.js';

export type FavourableDay = {
  readonly date: CalendarDate;
  readonly state: DayState;
};

export type FavourableConditionsEntry = {
  readonly slug: string;
  readonly name: string;
  readonly category: FavourableConditionsCategory;
  readonly scientificName?: string;
  readonly consecutiveDays: number;
  readonly approximate: boolean;
  readonly daysWithoutWeather: number;
  readonly days: readonly FavourableDay[];
  readonly stretches: readonly FavourableStretch[];
};

export type FavourableDayPrimitives = {
  date: string;
  state: DayState;
};

export type FavourableConditionsEntryPrimitives = {
  slug: string;
  name: string;
  category: FavourableConditionsCategory;
  scientificName?: string;
  consecutiveDays: number;
  approximate: boolean;
  daysWithoutWeather: number;
  days: FavourableDayPrimitives[];
  stretches: FavourableStretchPrimitives[];
};
