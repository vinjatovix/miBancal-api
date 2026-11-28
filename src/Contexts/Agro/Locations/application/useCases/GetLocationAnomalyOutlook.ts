import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import { createError } from '../../../../../shared/errors/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type {
  AnomalyReadRepository,
  FavourableConditionsView,
  PestEmergenceView
} from '../../../Anomalies/application/queries/index.js';
import {
  countFromIn,
  seasonContaining
} from '../../../Anomalies/domain/emergence/index.js';
import { PAST_DAYS_SHOWN } from '../../../Anomalies/domain/favourableConditions/index.js';
import {
  anomalyOutlookToPrimitives,
  assessAnomalyOutlook,
  type AnomalyOutlookPrimitives
} from '../../../Anomalies/domain/outlook/index.js';
import type { SiteWeatherReader } from '../../../shared/application/weather/index.js';
import {
  coordinatesOf,
  earlierOf,
  type SiteWeather,
  type SiteWeatherNeed
} from '../../../shared/domain/siteWeather/index.js';
import type { Hemisphere } from '../../domain/entities/types/Hemisphere.js';
import type { LocationRepository } from '../../domain/repositories/interfaces/LocationRepository.js';

export type GetLocationAnomalyOutlookDependencies = {
  locationRepository: LocationRepository;
  anomalyReadRepository: AnomalyReadRepository;
  siteWeatherReader: SiteWeatherReader;
  clock: () => Date;
};

export class GetLocationAnomalyOutlook {
  private readonly locationRepository: LocationRepository;
  private readonly anomalyReadRepository: AnomalyReadRepository;
  private readonly siteWeatherReader: SiteWeatherReader;
  private readonly clock: () => Date;

  constructor({
    locationRepository,
    anomalyReadRepository,
    siteWeatherReader,
    clock
  }: GetLocationAnomalyOutlookDependencies) {
    this.locationRepository = locationRepository;
    this.anomalyReadRepository = anomalyReadRepository;
    this.siteWeatherReader = siteWeatherReader;
    this.clock = clock;
  }

  async execute(
    locationId: string,
    userId: string
  ): Promise<AnomalyOutlookPrimitives> {
    const location = ensureFound(
      await this.locationRepository.findOwnedActiveById(locationId, userId),
      'Location',
      locationId
    );
    const coordinates = coordinatesOf(location);
    const { hemisphere } = location;

    if (coordinates === undefined || hemisphere === undefined) {
      return anomalyOutlookToPrimitives({
        status: 'unavailable',
        reason: 'noSiteCoordinates'
      });
    }

    const [pests, sheets] = await Promise.all([
      this.anomalyReadRepository.listActivePestEmergences(),
      this.anomalyReadRepository.listActiveFavourableConditions()
    ]);
    const pastFrom = this.firstPastDayNeeded(pests, sheets, hemisphere);
    const weather = await this.weatherAt({
      siteId: location.id,
      coordinates,
      ...(pastFrom !== undefined && { pastFrom })
    });

    return anomalyOutlookToPrimitives(
      assessAnomalyOutlook({ hemisphere, weather, pests, sheets })
    );
  }

  // The site's day, unknown until the weather is read, is never earlier than
  // yesterday in UTC, so no count-from day it needs can be earlier than these.
  private firstPastDayNeeded(
    pests: readonly PestEmergenceView[],
    sheets: readonly FavourableConditionsView[],
    hemisphere: Hemisphere
  ): CalendarDate | undefined {
    const earliestSiteToday = CalendarDate.utcDayOf(this.clock()).addDays(-1);
    const season = seasonContaining(earliestSiteToday, hemisphere);
    const conditionsFrom =
      sheets.length > 0
        ? earliestSiteToday.addDays(-PAST_DAYS_SHOWN)
        : undefined;

    return pests
      .map(({ emergence }) =>
        countFromIn(season, emergence.countFrom, hemisphere)
      )
      .reduce<CalendarDate | undefined>(
        (earliest, day) => earlierOf(earliest, day),
        conditionsFrom
      );
  }

  private async weatherAt(need: SiteWeatherNeed): Promise<SiteWeather> {
    const weatherBySite = await this.siteWeatherReader.read([need]);
    const weather = weatherBySite.get(need.siteId);

    if (weather === undefined) {
      throw createError.internal(`No weather was read for site ${need.siteId}`);
    }

    return weather;
  }
}
