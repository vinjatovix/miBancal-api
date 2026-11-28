import { GetCellClimatology } from '../../../../../src/Contexts/Weather/Climatology/application/useCases/GetCellClimatology.js';
import { ResolveCellForecast } from '../../../../../src/Contexts/Weather/Forecast/application/useCases/ResolveCellForecast.js';
import { GetTemperatureOutlook } from '../../../../../src/Contexts/Weather/Outlook/application/useCases/GetTemperatureOutlook.js';
import { CacheRepositoryFake } from '../../../shared/__mocks__/CacheRepositoryFake.js';
import {
  fakeLogger,
  type FakeLogger
} from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { InMemoryCellClimatologyRepository } from '../../Climatology/__mocks__/InMemoryCellClimatologyRepository.js';
import { ForecastProviderFake } from '../../Forecast/__mocks__/ForecastProviderFake.js';
import { RegisterRequestedCellFake } from '../../Forecast/__mocks__/RegisterRequestedCellFake.js';
import { InMemoryWeatherHistoryRepository } from '../../History/__mocks__/InMemoryWeatherHistoryRepository.js';

export const OUTLOOK_PRECISION = 6;

export type TemperatureOutlookFixture = {
  provider: ForecastProviderFake;
  cache: CacheRepositoryFake;
  history: InMemoryWeatherHistoryRepository;
  climatologies: InMemoryCellClimatologyRepository;
  registration: RegisterRequestedCellFake;
  logger: FakeLogger;
  outlook: GetTemperatureOutlook;
};

export const clockAt = (instant: string): (() => Date) => {
  return () => new Date(instant);
};

export const temperatureOutlookFixture = (
  provider = new ForecastProviderFake(),
  clock: () => Date = () => new Date()
): TemperatureOutlookFixture => {
  const cache = new CacheRepositoryFake();
  const history = new InMemoryWeatherHistoryRepository();
  const climatologies = new InMemoryCellClimatologyRepository();
  const registration = new RegisterRequestedCellFake();
  const logger = fakeLogger();
  const resolveCellForecast = new ResolveCellForecast({
    forecastProvider: provider,
    cacheRepository: cache,
    registerRequestedCell: registration.asUseCase(),
    weatherForecastTtlSeconds: 7200,
    weatherForecastStaleGraceSeconds: 86400,
    logger
  });

  return {
    provider,
    cache,
    history,
    climatologies,
    registration,
    logger,
    outlook: new GetTemperatureOutlook({
      resolveCellForecast,
      weatherHistoryRepository: history,
      getCellClimatology: new GetCellClimatology({
        cellClimatologyRepository: climatologies,
        weatherGeohashPrecision: OUTLOOK_PRECISION
      }),
      weatherGeohashPrecision: OUTLOOK_PRECISION,
      logger,
      clock
    })
  };
};
