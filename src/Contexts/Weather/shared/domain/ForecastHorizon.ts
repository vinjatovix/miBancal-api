import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';

export const OPEN_METEO_FORECAST_MAX_DAYS = 16;
export const DEFAULT_FORECAST_DAYS = 7;

export class ForecastHorizon {
  private constructor(readonly days: number) {}

  static create(days: number = DEFAULT_FORECAST_DAYS): ForecastHorizon {
    if (
      !Number.isInteger(days) ||
      days < 1 ||
      days > OPEN_METEO_FORECAST_MAX_DAYS
    ) {
      throw new InvalidArgumentException(
        `<ForecastHorizon> must be an integer between 1 and ${OPEN_METEO_FORECAST_MAX_DAYS}`
      );
    }
    return new ForecastHorizon(days);
  }
}
