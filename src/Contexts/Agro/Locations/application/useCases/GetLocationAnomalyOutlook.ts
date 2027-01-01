import type {
  AnomalyReadRepository,
  PestEmergenceView,
  RemedySummaryReader,
  WeatherRiskView
} from '../../../Anomalies/application/queries/index.js';
import {
  anomalyOutlookToPrimitives,
  assessAnomalyOutlook,
  type AnomalyOutlookPrimitives,
  outlookPastFrom,
  remedySlugsOf
} from '../../../Anomalies/domain/outlook/index.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { ListLocationLivingCrops } from '../../../PlantInstances/application/useCases/index.js';
import {
  requireSiteWeather,
  type SiteWeatherReader
} from '../../../shared/application/weather/index.js';
import { outlookSiteOf } from '../../domain/outlookSite.js';

export type GetLocationAnomalyOutlookDependencies = {
  gardenAccess: GardenAccess;
  anomalyReadRepository: AnomalyReadRepository;
  siteWeatherReader: SiteWeatherReader;
  remedySummaryReader: RemedySummaryReader;
  listLocationLivingCrops: ListLocationLivingCrops;
  clock: () => Date;
};

export class GetLocationAnomalyOutlook {
  private readonly gardenAccess: GardenAccess;
  private readonly anomalyReadRepository: AnomalyReadRepository;
  private readonly siteWeatherReader: SiteWeatherReader;
  private readonly remedySummaryReader: RemedySummaryReader;
  private readonly listLocationLivingCrops: ListLocationLivingCrops;
  private readonly clock: () => Date;

  constructor({
    gardenAccess,
    anomalyReadRepository,
    siteWeatherReader,
    remedySummaryReader,
    listLocationLivingCrops,
    clock
  }: GetLocationAnomalyOutlookDependencies) {
    this.gardenAccess = gardenAccess;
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
    const { record: location, ownerId } = await this.gardenAccess.openLocation(
      locationId,
      userId
    );
    const site = outlookSiteOf(location);

    if (site === undefined) {
      return anomalyOutlookToPrimitives({
        status: 'unavailable',
        reason: 'noSiteCoordinates'
      });
    }

    const { coordinates, hemisphere } = site;
    const [pests, weatherRisks, crops] = await Promise.all([
      this.anomalyReadRepository.listActivePestEmergences(),
      this.anomalyReadRepository.listActiveWeatherRisks(),
      this.listLocationLivingCrops.execute(location.id, ownerId)
    ]);
    const pastFrom = outlookPastFrom({
      pests,
      weatherRisks,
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
      this.remedyNamesOf([...pests, ...weatherRisks])
    ]);

    return anomalyOutlookToPrimitives(
      assessAnomalyOutlook({
        hemisphere,
        weather: requireSiteWeather(weatherBySite, location.id),
        pests,
        weatherRisks,
        crops,
        remedyNames
      })
    );
  }

  private async remedyNamesOf(
    views: readonly (PestEmergenceView | WeatherRiskView)[]
  ): Promise<ReadonlyMap<string, string>> {
    const slugs = remedySlugsOf(views);
    if (slugs.length === 0) return new Map();

    const summaries =
      await this.remedySummaryReader.findActiveSummariesBySlugs(slugs);

    return new Map(summaries.map(({ slug, name }) => [slug, name]));
  }
}
