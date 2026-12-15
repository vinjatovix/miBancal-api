import type {
  AnomalyReadRepository,
  PestEmergenceView,
  WeatherRiskView
} from '../../../Anomalies/application/queries/index.js';
import {
  addAlertCounts,
  anomalyAlertCountsOf,
  type AnomalyAlertCounts,
  assessAnomalyOutlook,
  NO_ALERTS,
  type OutlookCrop,
  outlookPastFrom
} from '../../../Anomalies/domain/outlook/index.js';
import type { ListLocationLivingCrops } from '../../../PlantInstances/application/useCases/index.js';
import {
  requireSiteWeather,
  type SiteWeatherReader
} from '../../../shared/application/weather/index.js';
import type {
  SiteWeather,
  SiteWeatherNeed
} from '../../../shared/domain/siteWeather/index.js';
import type { Location } from '../../domain/entities/Location.js';
import { type OutlookSite, outlookSiteOf } from '../../domain/outlookSite.js';
import type { LocationRepository } from '../../domain/repositories/interfaces/LocationRepository.js';
import type {
  AnomalyAlertLocation,
  AnomalyAlertSummary,
  AvailableAnomalyAlertLocation
} from './types/AnomalyAlertSummary.js';

export type GetAnomalyAlertSummaryDependencies = {
  locationRepository: LocationRepository;
  anomalyReadRepository: AnomalyReadRepository;
  siteWeatherReader: SiteWeatherReader;
  listLocationLivingCrops: ListLocationLivingCrops;
  clock: () => Date;
};

type SitedLocation = {
  readonly locationId: string;
  readonly site: OutlookSite;
};

type CropsAtSite = SitedLocation & {
  readonly crops: readonly OutlookCrop[];
};

type AnomalyCatalog = {
  readonly pests: readonly PestEmergenceView[];
  readonly weatherRisks: readonly WeatherRiskView[];
};

const NO_REMEDY_NAMES: ReadonlyMap<string, string> = new Map();

const sitedLocationsOf = (
  locations: readonly Location[]
): readonly SitedLocation[] =>
  locations.flatMap((location) => {
    const site = outlookSiteOf(location);
    return site === undefined ? [] : [{ locationId: location.id, site }];
  });

const unavailableAt = (locationId: string): AnomalyAlertLocation => ({
  locationId,
  status: 'unavailable',
  reason: 'noSiteCoordinates'
});

const totalsOf = (items: readonly AnomalyAlertLocation[]): AnomalyAlertCounts =>
  items.reduce<AnomalyAlertCounts>(
    (totals, item) =>
      item.status === 'available' ? addAlertCounts(totals, item) : totals,
    NO_ALERTS
  );

export class GetAnomalyAlertSummary {
  private readonly locationRepository: LocationRepository;
  private readonly anomalyReadRepository: AnomalyReadRepository;
  private readonly siteWeatherReader: SiteWeatherReader;
  private readonly listLocationLivingCrops: ListLocationLivingCrops;
  private readonly clock: () => Date;

  constructor({
    locationRepository,
    anomalyReadRepository,
    siteWeatherReader,
    listLocationLivingCrops,
    clock
  }: GetAnomalyAlertSummaryDependencies) {
    this.locationRepository = locationRepository;
    this.anomalyReadRepository = anomalyReadRepository;
    this.siteWeatherReader = siteWeatherReader;
    this.listLocationLivingCrops = listLocationLivingCrops;
    this.clock = clock;
  }

  async execute(userId: string): Promise<AnomalyAlertSummary> {
    const locations = await this.locationRepository.findByUserId(userId);
    const sited = sitedLocationsOf(locations);
    const available =
      sited.length === 0
        ? new Map<string, AvailableAnomalyAlertLocation>()
        : await this.availableItemsOf(sited, userId);
    const items = locations.map(
      ({ id }) => available.get(id) ?? unavailableAt(id)
    );

    return { totals: totalsOf(items), locations: items };
  }

  private async availableItemsOf(
    sited: readonly SitedLocation[],
    userId: string
  ): Promise<ReadonlyMap<string, AvailableAnomalyAlertLocation>> {
    const [pests, weatherRisks, sites] = await Promise.all([
      this.anomalyReadRepository.listActivePestEmergences(),
      this.anomalyReadRepository.listActiveWeatherRisks(),
      this.withLivingCrops(sited, userId)
    ]);
    const catalog = { pests, weatherRisks };
    const weatherBySite = await this.siteWeatherReader.read(
      this.weatherNeedsOf(sites, catalog)
    );

    return new Map(
      sites.map((site) => [
        site.locationId,
        this.availableItemOf(site, catalog, weatherBySite)
      ])
    );
  }

  private withLivingCrops(
    sited: readonly SitedLocation[],
    userId: string
  ): Promise<CropsAtSite[]> {
    return Promise.all(
      sited.map(async (location) => ({
        ...location,
        crops: await this.listLocationLivingCrops.execute(
          location.locationId,
          userId
        )
      }))
    );
  }

  private weatherNeedsOf(
    sites: readonly CropsAtSite[],
    { pests, weatherRisks }: AnomalyCatalog
  ): SiteWeatherNeed[] {
    const now = this.clock();

    return sites.map(({ locationId, site: { coordinates, hemisphere } }) => {
      const pastFrom = outlookPastFrom({
        pests,
        weatherRisks,
        hemisphere,
        now
      });

      return {
        siteId: locationId,
        coordinates,
        ...(pastFrom !== undefined && { pastFrom })
      };
    });
  }

  private availableItemOf(
    { locationId, site, crops }: CropsAtSite,
    { pests, weatherRisks }: AnomalyCatalog,
    weatherBySite: ReadonlyMap<string, SiteWeather>
  ): AvailableAnomalyAlertLocation {
    const outlook = assessAnomalyOutlook({
      hemisphere: site.hemisphere,
      weather: requireSiteWeather(weatherBySite, locationId),
      pests,
      weatherRisks,
      crops,
      remedyNames: NO_REMEDY_NAMES
    });

    return {
      locationId,
      status: 'available',
      ...anomalyAlertCountsOf(outlook)
    };
  }
}
