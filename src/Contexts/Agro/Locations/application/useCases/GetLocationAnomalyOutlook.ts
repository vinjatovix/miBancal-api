import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import { createError } from '../../../../../shared/errors/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type {
  AnomalyReadRepository,
  FavourableConditionsView,
  PestEmergenceView,
  RemedySummaryReader
} from '../../../Anomalies/application/queries/index.js';
import {
  countFromIn,
  seasonContaining
} from '../../../Anomalies/domain/emergence/index.js';
import { PAST_DAYS_SHOWN } from '../../../Anomalies/domain/favourableConditions/index.js';
import {
  anomalyOutlookToPrimitives,
  assessAnomalyOutlook,
  type AnomalyOutlookPrimitives,
  remedySlugsOf
} from '../../../Anomalies/domain/outlook/index.js';
import type { ListLocationLivingCrops } from '../../../PlantInstances/application/useCases/index.js';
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
  remedySummaryReader: RemedySummaryReader;
  listLocationLivingCrops: ListLocationLivingCrops;
  clock: () => Date;
};

export class GetLocationAnomalyOutlook {
  private readonly locationRepository: LocationRepository;
  private readonly anomalyReadRepository: AnomalyReadRepository;
  private readonly siteWeatherReader: SiteWeatherReader;
  private readonly remedySummaryReader: RemedySummaryReader;
  private readonly listLocationLivingCrops: ListLocationLivingCrops;
  private readonly clock: () => Date;

  constructor({
    locationRepository,
    anomalyReadRepository,
    siteWeatherReader,
    remedySummaryReader,
    listLocationLivingCrops,
    clock
  }: GetLocationAnomalyOutlookDependencies) {
    this.locationRepository = locationRepository;
    this.anomalyReadRepository = anomalyReadRepository;
    this.siteWeatherReader = siteWeatherReader;
    this.remedySummaryReader = remedySummaryReader;
    this.listLocationLivingCrops = listLocationLivingCrops;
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

    const [pests, sheets, crops] = await Promise.all([
      this.anomalyReadRepository.listActivePestEmergences(),
      this.anomalyReadRepository.listActiveFavourableConditions(),
      this.listLocationLivingCrops.execute(location.id, userId)
    ]);
    const pastFrom = this.firstPastDayNeeded(pests, sheets, hemisphere);
    const [weather, remedyNames] = await Promise.all([
      this.weatherAt({
        siteId: location.id,
        coordinates,
        ...(pastFrom !== undefined && { pastFrom })
      }),
      this.remedyNamesOf([...pests, ...sheets])
    ]);

    return anomalyOutlookToPrimitives(
      assessAnomalyOutlook({
        hemisphere,
        weather,
        pests,
        sheets,
        crops,
        remedyNames
      })
    );
  }

  private async remedyNamesOf(
    views: readonly (PestEmergenceView | FavourableConditionsView)[]
  ): Promise<ReadonlyMap<string, string>> {
    const slugs = remedySlugsOf(views);
    if (slugs.length === 0) return new Map();

    const summaries =
      await this.remedySummaryReader.findActiveSummariesBySlugs(slugs);

    return new Map(summaries.map(({ slug, name }) => [slug, name]));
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
