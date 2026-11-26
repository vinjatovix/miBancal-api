import type {
  ForecastProvider,
  ForecastRequest,
  ProviderForecast
} from '../../../../../src/Contexts/Weather/Forecast/domain/index.js';
import {
  addCivilDays,
  WeatherProviderUnavailableError,
  type DailyTemperatureSample
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';

type ProviderBehaviour = 'answers' | 'unavailable';

export type ForecastProviderFakeOptions = {
  firstDay?: string;
  timezone?: string;
  temperatures?: { min: number; max: number };
  recentDays?: DailyTemperatureSample[];
};

export class ForecastProviderFake implements ForecastProvider {
  readonly requests: ForecastRequest[] = [];
  private behaviour: ProviderBehaviour = 'answers';

  constructor(private readonly options: ForecastProviderFakeOptions = {}) {}

  becomeUnavailable(): this {
    this.behaviour = 'unavailable';
    return this;
  }

  get calls(): number {
    return this.requests.length;
  }

  async fetchForecast(request: ForecastRequest): Promise<ProviderForecast> {
    this.requests.push(request);
    await Promise.resolve();

    if (this.behaviour === 'unavailable') {
      throw new WeatherProviderUnavailableError();
    }

    const {
      firstDay = '2026-06-10',
      timezone,
      temperatures,
      recentDays
    } = this.options;
    const values = temperatures ?? { min: 12, max: 24 };

    return {
      coordinates: request.coordinates.toPrimitives(),
      ...(timezone !== undefined && { timezone }),
      recentDays:
        recentDays ??
        Array.from({ length: request.pastDays }, (_, index) => ({
          date: addCivilDays(firstDay, index - request.pastDays),
          ...values
        })),
      days: Array.from({ length: request.days }, (_, index) => ({
        date: addCivilDays(firstDay, index),
        temperature: { ...values }
      }))
    };
  }
}
