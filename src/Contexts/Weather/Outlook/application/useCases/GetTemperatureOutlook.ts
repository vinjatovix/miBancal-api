import {
  Coordinates,
  GeographicCell
} from '../../../../shared/domain/spatial/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import type { GetCellClimatology } from '../../../Climatology/application/useCases/GetCellClimatology.js';
import type { ResolveCellForecast } from '../../../Forecast/application/useCases/ResolveCellForecast.js';
import type { WeatherForecast } from '../../../Forecast/domain/index.js';
import type { WeatherHistoryRepository } from '../../../History/domain/index.js';
import {
  addCivilDays,
  civilDayIn,
  WeatherProviderUnavailableError,
  type DailyTemperatureSample
} from '../../../shared/domain/index.js';
import {
  forecastFrom,
  mergePastDays,
  providerTemperatures,
  type TemperatureOutlook
} from '../../domain/index.js';

export type GetTemperatureOutlookInput = {
  latitude: number;
  longitude: number;
  from?: string;
};

export type GetTemperatureOutlookDependencies = {
  resolveCellForecast: ResolveCellForecast;
  weatherHistoryRepository: WeatherHistoryRepository;
  getCellClimatology: GetCellClimatology;
  weatherGeohashPrecision: number;
  logger: AppLogger;
  clock: () => Date;
};

export class GetTemperatureOutlook {
  private readonly resolveCellForecast: ResolveCellForecast;
  private readonly weatherHistoryRepository: WeatherHistoryRepository;
  private readonly getCellClimatology: GetCellClimatology;
  private readonly precision: number;
  private readonly logger: AppLogger;
  private readonly clock: () => Date;

  constructor({
    resolveCellForecast,
    weatherHistoryRepository,
    getCellClimatology,
    weatherGeohashPrecision,
    logger,
    clock
  }: GetTemperatureOutlookDependencies) {
    this.resolveCellForecast = resolveCellForecast;
    this.weatherHistoryRepository = weatherHistoryRepository;
    this.getCellClimatology = getCellClimatology;
    this.precision = weatherGeohashPrecision;
    this.logger = logger;
    this.clock = clock;
  }

  async execute(
    input: GetTemperatureOutlookInput
  ): Promise<TemperatureOutlook> {
    const cell = GeographicCell.fromCoordinates(
      Coordinates.fromPrimitives({
        latitude: input.latitude,
        longitude: input.longitude
      }),
      this.precision
    );
    const forecast = await this.forecastOf(cell);
    const today = civilDayIn(this.clock(), forecast?.timezone);
    const provider =
      forecast === undefined ? [] : providerTemperatures(forecast);
    const [past, typical] = await Promise.all([
      this.pastDays(cell.value, input.from, today, provider),
      this.getCellClimatology.execute({ cell: cell.value })
    ]);

    return {
      cell: cell.value,
      today,
      past,
      forecast: forecastFrom(provider, today),
      ...(typical !== undefined && { typical })
    };
  }

  private async forecastOf(
    cell: GeographicCell
  ): Promise<WeatherForecast | undefined> {
    try {
      return await this.resolveCellForecast.execute(cell);
    } catch (error) {
      if (error instanceof WeatherProviderUnavailableError) {
        this.logger.warn(
          `Temperature outlook for cell ${cell.value} continues without a forecast`
        );
        return undefined;
      }
      throw error;
    }
  }

  private async pastDays(
    cell: string,
    from: string | undefined,
    today: string,
    provider: readonly DailyTemperatureSample[]
  ): Promise<DailyTemperatureSample[]> {
    if (from === undefined || from >= today) return [];

    const stored = await this.weatherHistoryRepository.findDailyTemperatures(
      cell,
      from,
      addCivilDays(today, -1)
    );

    return mergePastDays({ from, today, stored, provider });
  }
}
