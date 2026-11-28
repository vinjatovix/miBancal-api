import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import { createError } from '../../../../../shared/errors/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type {
  AnomalyReadRepository,
  PestEmergenceView
} from '../../../Anomalies/application/queries/index.js';
import {
  anomalyOutlookToPrimitives,
  assessAnomalyOutlook,
  countFromIn,
  seasonContaining,
  type AnomalyOutlookPrimitives
} from '../../../Anomalies/domain/emergence/index.js';
import type { SiteWeatherReader } from '../../../shared/application/weather/index.js';
import {
  coordinatesOf,
  earlierOf,
  type SiteWeather,
  type SiteWeatherNeed
} from '../../../shared/domain/degreeDays/index.js';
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

    const pests = await this.anomalyReadRepository.listActivePestEmergences();
    const pastFrom = this.firstPastDayNeeded(pests, hemisphere);
    const weather = await this.weatherAt({
      siteId: location.id,
      coordinates,
      ...(pastFrom !== undefined && { pastFrom })
    });

    return anomalyOutlookToPrimitives(
      assessAnomalyOutlook({ hemisphere, weather, pests })
    );
  }

  // The site's day, unknown until the weather is read, is never earlier than
  // yesterday in UTC, so no count-from day it needs can be earlier than these.
  private firstPastDayNeeded(
    pests: readonly PestEmergenceView[],
    hemisphere: Hemisphere
  ): CalendarDate | undefined {
    const season = seasonContaining(
      CalendarDate.utcDayOf(this.clock()).addDays(-1),
      hemisphere
    );

    return pests
      .map(({ emergence }) =>
        countFromIn(season, emergence.countFrom, hemisphere)
      )
      .reduce<CalendarDate | undefined>(earlierOf, undefined);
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
