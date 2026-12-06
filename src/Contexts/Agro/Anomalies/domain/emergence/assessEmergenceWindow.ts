import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { Hemisphere } from '../../../Locations/domain/entities/types/Hemisphere.js';
import { DegreeDayProjector } from '../../../shared/domain/degreeDays/index.js';
import type { SiteWeather } from '../../../shared/domain/siteWeather/index.js';
import { emergenceFlightStates } from './emergenceFlightStates.js';
import { countFromIn, seasonContaining } from './EmergenceSeason.js';
import { SeasonDegreeDays } from './SeasonDegreeDays.js';
import type {
  EmergenceProjection,
  EmergenceThresholdOutlook,
  EmergenceThresholdPrimitives,
  EmergenceWindow,
  PestEmergencePrimitives,
  PestEmergenceView
} from './types/index.js';

export type EmergenceWindowInput = {
  readonly pest: PestEmergenceView;
  readonly weather: SiteWeather;
  readonly hemisphere: Hemisphere;
};

type ThresholdContext = {
  readonly ledger: SeasonDegreeDays;
  readonly weather: SiteWeather;
  readonly model: PestEmergencePrimitives;
  readonly projectFrom: CalendarDate;
  readonly seasonEnd: CalendarDate;
};

const laterOf = (a: CalendarDate, b: CalendarDate): CalendarDate =>
  a.isBefore(b) ? b : a;

const thresholdBaseOf = ({
  point,
  degreeDays,
  approximate
}: EmergenceThresholdPrimitives) => ({
  point,
  degreeDays,
  approximate: approximate === true
});

const TOLERATED_DAYS_WITHOUT_WEATHER = 7;

// Days without weather add nothing, so a date projected over too many of them
// would be late: the harmful direction when warning about a pest.
const projectionOf = (
  { degreeDays }: EmergenceThresholdPrimitives,
  { ledger, weather, model, projectFrom, seasonEnd }: ThresholdContext
): EmergenceProjection =>
  ledger.daysWithoutWeather > TOLERATED_DAYS_WITHOUT_WEATHER
    ? { kind: 'unavailable', reason: 'weatherHistoryIncomplete' }
    : DegreeDayProjector.project({
        startDay: projectFrom,
        remainingGdd: degreeDays - ledger.total,
        weather,
        profile: model,
        until: seasonEnd
      });

const expectedThreshold = (
  threshold: EmergenceThresholdPrimitives,
  context: ThresholdContext
): EmergenceThresholdOutlook => ({
  ...thresholdBaseOf(threshold),
  state: 'expected',
  projection: projectionOf(threshold, context)
});

const thresholdOutlook = (
  threshold: EmergenceThresholdPrimitives,
  context: ThresholdContext
): EmergenceThresholdOutlook => {
  const reachedAt = context.ledger.reachedOn(threshold.degreeDays);

  return reachedAt === undefined
    ? expectedThreshold(threshold, context)
    : { ...thresholdBaseOf(threshold), state: 'reached', reachedAt };
};

export const assessEmergenceWindow = ({
  pest,
  weather,
  hemisphere
}: EmergenceWindowInput): EmergenceWindow => {
  const { slug, name, scientificName, emergence: model } = pest;
  const { today } = weather;
  const season = seasonContaining(today, hemisphere);
  const countFrom = countFromIn(season, model.countFrom, hemisphere);
  const ledger = SeasonDegreeDays.build({
    weather,
    profile: model,
    from: countFrom,
    today
  });
  const context = {
    ledger,
    weather,
    model,
    projectFrom: laterOf(today, countFrom),
    seasonEnd: season.end
  };

  return {
    slug,
    name,
    ...(scientificName !== undefined && { scientificName }),
    countFrom,
    started: !today.isBefore(countFrom),
    accumulatedDegreeDays: ledger.total,
    daysWithoutWeather: ledger.daysWithoutWeather,
    approximate: hemisphere === 'south',
    flights: emergenceFlightStates(
      model.flights.map(({ thresholds }) =>
        thresholds.map((threshold) => thresholdOutlook(threshold, context))
      ),
      today
    )
  };
};
