import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type {
  AnomalyReadRepository,
  FavourableConditionsView,
  PestEmergenceView,
  RemedySummaryReader
} from '../../../Anomalies/application/queries/index.js';
import {
  anomalyOutlookToPrimitives,
  assessAnomalyOutlook,
  type AnomalyOutlookPrimitives,
  outlookPastFrom,
  remedySlugsOf
} from '../../../Anomalies/domain/outlook/index.js';
import type { ListLocationLivingCrops } from '../../../PlantInstances/application/useCases/index.js';
import {
  requireSiteWeather,
  type SiteWeatherReader
} from '../../../shared/application/weather/index.js';
import { outlookSiteOf } from '../../domain/outlookSite.js';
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
    const site = outlookSiteOf(location);

    if (site === undefined) {
      return anomalyOutlookToPrimitives({
        status: 'unavailable',
        reason: 'noSiteCoordinates'
      });
    }

    const { coordinates, hemisphere } = site;
    const [pests, sheets, crops] = await Promise.all([
      this.anomalyReadRepository.listActivePestEmergences(),
      this.anomalyReadRepository.listActiveFavourableConditions(),
      this.listLocationLivingCrops.execute(location.id, userId)
    ]);
    const pastFrom = outlookPastFrom({
      pests,
      sheets,
      hemisphere,
      now: this.clock()
    });
    const [weatherBySite, remedyNames] = await Promise.all([
      this.siteWeatherReader.read([
        {
          siteId: location.id,
          coordinates,
          ...(pastFrom !== undefined && { pastFrom })
        }
      ]),
      this.remedyNamesOf([...pests, ...sheets])
    ]);

    return anomalyOutlookToPrimitives(
      assessAnomalyOutlook({
        hemisphere,
        weather: requireSiteWeather(weatherBySite, location.id),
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
}
