import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import {
  dailyDegreeDays,
  type DegreeDayProfile
} from '../../../shared/domain/degreeDays/index.js';
import {
  coordinatesOf,
  type SiteWeather
} from '../../../shared/domain/siteWeather/index.js';
import type { CropResidence } from '../entities/types/index.js';
import { siteIdOfResidence, type CropPlaces } from './CropPlaces.js';
import type { NurseryPeriod } from './nurseryPeriod.js';

export type CropDayLedgerInput = {
  readonly residences: readonly CropResidence[];
  readonly places: CropPlaces;
  readonly weatherBySite: ReadonlyMap<string, SiteWeather>;
  readonly profile: DegreeDayProfile;
  readonly from: CalendarDate;
  readonly today: CalendarDate;
  readonly nursery?: NurseryPeriod | undefined;
};

type LedgerDay =
  | { readonly kind: 'degreeDays'; readonly degreeDays: number }
  | { readonly kind: 'indoors' }
  | { readonly kind: 'withoutWeather' };

type ClassifiedDay = {
  readonly entry: LedgerDay;
  readonly inGreenhouse: boolean;
  readonly inNursery: boolean;
};

const INDOORS: LedgerDay = { kind: 'indoors' };
const WITHOUT_WEATHER: LedgerDay = { kind: 'withoutWeather' };

const degreeDaysOf = (entry: LedgerDay | undefined): number =>
  entry?.kind === 'degreeDays' ? entry.degreeDays : 0;

const residenceOn = (
  residences: readonly CropResidence[],
  day: CalendarDate
): CropResidence | undefined =>
  residences.findLast((residence) => !day.isBefore(residence.from));

const outdoorEntry = (
  input: CropDayLedgerInput,
  residence: CropResidence,
  day: CalendarDate
): LedgerDay => {
  const siteId = siteIdOfResidence(residence, input.places.bedsById);
  const located =
    siteId !== undefined &&
    coordinatesOf(input.places.sitesById.get(siteId)) !== undefined;
  const temperatures = located
    ? input.weatherBySite.get(siteId)?.pastOn(day)
    : undefined;

  return temperatures === undefined
    ? WITHOUT_WEATHER
    : {
        kind: 'degreeDays',
        degreeDays: dailyDegreeDays(temperatures, input.profile)
      };
};

const nurseryOn = (
  nursery: NurseryPeriod | undefined,
  day: CalendarDate
): NurseryPeriod | undefined =>
  nursery !== undefined &&
  !day.isBefore(nursery.from) &&
  day.isBefore(nursery.until)
    ? nursery
    : undefined;

const classifyDayOutsideBeds = (
  input: CropDayLedgerInput,
  day: CalendarDate
): ClassifiedDay => {
  const nursery = nurseryOn(input.nursery, day);

  if (nursery === undefined) {
    return { entry: WITHOUT_WEATHER, inGreenhouse: false, inNursery: false };
  }

  // The nursery is not the planting bed, so that bed's environment says
  // nothing about where the seedling was raised.
  return {
    entry: outdoorEntry(input, nursery.residence, day),
    inGreenhouse: false,
    inNursery: true
  };
};

const classifyDay = (
  input: CropDayLedgerInput,
  day: CalendarDate
): ClassifiedDay => {
  const residence = residenceOn(input.residences, day);

  if (residence === undefined) {
    return classifyDayOutsideBeds(input, day);
  }

  const environment = input.places.bedsById.get(residence.bedId)?.environment;

  if (environment === 'indoor') {
    return { entry: INDOORS, inGreenhouse: false, inNursery: false };
  }

  return {
    entry: outdoorEntry(input, residence, day),
    inGreenhouse: environment === 'greenhouse',
    inNursery: false
  };
};

export class CropDayLedger {
  private constructor(
    private readonly from: CalendarDate,
    private readonly entries: readonly LedgerDay[],
    readonly visitedGreenhouse: boolean,
    readonly includesNurseryDays: boolean
  ) {}

  static build(input: CropDayLedgerInput): CropDayLedger {
    const length = Math.max(0, input.from.daysUntil(input.today));
    const days = Array.from({ length }, (_, offset) =>
      classifyDay(input, input.from.addDays(offset))
    );

    return new CropDayLedger(
      input.from,
      days.map(({ entry }) => entry),
      days.some(({ inGreenhouse }) => inGreenhouse),
      days.some(({ inNursery }) => inNursery)
    );
  }

  get daysIndoors(): number {
    return this.countOf('indoors');
  }

  get daysWithoutWeather(): number {
    return this.countOf('withoutWeather');
  }

  sumFrom(day: CalendarDate): number {
    return this.entriesFrom(day).reduce(
      (sum, entry) => sum + degreeDaysOf(entry),
      0
    );
  }

  reachedOn(day: CalendarDate, target: number): CalendarDate | undefined {
    const start = this.offsetOf(day);
    let sum = 0;

    for (let offset = start; offset < this.entries.length; offset += 1) {
      sum += degreeDaysOf(this.entries[offset]);
      if (sum >= target) {
        return this.from.addDays(offset);
      }
    }

    return undefined;
  }

  private entriesFrom(day: CalendarDate): readonly LedgerDay[] {
    return this.entries.slice(this.offsetOf(day));
  }

  private offsetOf(day: CalendarDate): number {
    return Math.max(0, this.from.daysUntil(day));
  }

  private countOf(kind: LedgerDay['kind']): number {
    return this.entries.filter((entry) => entry.kind === kind).length;
  }
}
