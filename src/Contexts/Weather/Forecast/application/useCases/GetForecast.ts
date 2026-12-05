import {
  Coordinates,
  GeographicCell
} from '../../../../shared/domain/spatial/index.js';
import {
  CoordinatesRequiredError,
  EMPTY_WEATHER_VARIABLE_SELECTION,
  ForecastHorizon,
  moonCalendar,
  type LunarEphemeris,
  type MoonCalendar,
  type WeatherVariableSelection
} from '../../../shared/domain/index.js';
import type { WeatherForecast } from '../../domain/index.js';
import type { ResolveCellForecast } from './ResolveCellForecast.js';

export type GetForecastInput = {
  latitude?: number | undefined;
  longitude?: number | undefined;
  days?: number | undefined;
  variables?: WeatherVariableSelection | undefined;
};

export type ForecastView = WeatherForecast & {
  variables: WeatherVariableSelection;
  moonByDate: MoonCalendar;
};

export type GetForecastDependencies = {
  resolveCellForecast: ResolveCellForecast;
  weatherGeohashPrecision: number;
  lunarEphemeris: LunarEphemeris;
};

export class GetForecast {
  private readonly resolveCellForecast: ResolveCellForecast;
  private readonly precision: number;
  private readonly lunarEphemeris: LunarEphemeris;

  constructor({
    resolveCellForecast,
    weatherGeohashPrecision,
    lunarEphemeris
  }: GetForecastDependencies) {
    this.resolveCellForecast = resolveCellForecast;
    this.precision = weatherGeohashPrecision;
    this.lunarEphemeris = lunarEphemeris;
  }

  async execute(input: GetForecastInput): Promise<ForecastView> {
    if (input.latitude === undefined || input.longitude === undefined) {
      throw new CoordinatesRequiredError();
    }

    const coordinates = Coordinates.fromPrimitives({
      latitude: input.latitude,
      longitude: input.longitude
    });
    const horizon = ForecastHorizon.create(input.days);
    const variables = input.variables ?? EMPTY_WEATHER_VARIABLE_SELECTION;
    const cell = GeographicCell.fromCoordinates(coordinates, this.precision);
    const forecast = await this.resolveCellForecast.execute(cell);

    return this.present(forecast, horizon, variables);
  }

  private present(
    forecast: WeatherForecast,
    horizon: ForecastHorizon,
    variables: WeatherVariableSelection
  ): ForecastView {
    const days = forecast.days.slice(0, horizon.days);

    return {
      ...forecast,
      days,
      variables,
      moonByDate: moonCalendar(
        this.lunarEphemeris,
        variables,
        forecast.coordinates,
        days.map(({ date }) => ({ date, timezone: forecast.timezone }))
      )
    };
  }
}
