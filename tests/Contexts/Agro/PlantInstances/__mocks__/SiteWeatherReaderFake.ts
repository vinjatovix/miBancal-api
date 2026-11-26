import type {
  SiteWeatherReader,
  SiteWeatherRequest
} from '../../../../../src/Contexts/Agro/PlantInstances/application/queries/index.js';
import type { SiteWeather } from '../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/index.js';
import { SiteWeatherMother } from '../domain/thermal/SiteWeatherMother.js';

export const SITE_WEATHER_FAKE_TODAY = '2026-06-21';

export class SiteWeatherReaderFake implements SiteWeatherReader {
  readonly calls: Array<readonly SiteWeatherRequest[]> = [];

  constructor(
    private readonly bySite: ReadonlyMap<string, SiteWeather> = new Map(),
    private readonly fallback: SiteWeather = SiteWeatherMother.on(
      SITE_WEATHER_FAKE_TODAY
    ).build()
  ) {}

  get readCount(): number {
    return this.calls.length;
  }

  requestedSiteIds(): string[] {
    return this.calls.flatMap((requests) =>
      requests.map(({ siteId }) => siteId)
    );
  }

  read(
    requests: readonly SiteWeatherRequest[]
  ): Promise<ReadonlyMap<string, SiteWeather>> {
    this.calls.push([...requests]);

    return Promise.resolve(
      new Map(
        requests.map(({ siteId }) => [
          siteId,
          this.bySite.get(siteId) ?? this.fallback
        ])
      )
    );
  }
}
