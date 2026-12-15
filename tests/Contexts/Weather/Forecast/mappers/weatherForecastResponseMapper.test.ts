import { describe, expect, it } from '@jest/globals';

import type { ForecastView } from '../../../../../src/Contexts/Weather/Forecast/application/useCases/GetForecast.js';
import type { WeatherForecastDay } from '../../../../../src/Contexts/Weather/Forecast/domain/index.js';
import { toWeatherForecastResponse } from '../../../../../src/Contexts/Weather/Forecast/mappers/weatherForecastResponseMapper.js';
import {
  EMPTY_WEATHER_VARIABLE_SELECTION,
  moonCalendar,
  WEATHER_VARIABLES,
  type WeatherVariable
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { LunarEphemerisFake } from '../../__mocks__/LunarEphemerisFake.js';
import { AgronomicMeasurementsMother } from '../../shared/domain/AgronomicMeasurementsMother.js';
import { buildForecastSnapshotDay } from '../__seeders__/forecastSnapshotSeeder.js';

const COORDINATES = { latitude: 40.416, longitude: -3.708 };

const enrichedDay = (date: string): WeatherForecastDay => ({
  date,
  temperature: { min: 5, max: 15, mean: 10 },
  precipitation: 1.5,
  ...AgronomicMeasurementsMother.forecastStyle()
});

const forecastView = (
  variables: ReadonlySet<WeatherVariable>,
  moonSelection: ReadonlySet<WeatherVariable> = variables,
  days: WeatherForecastDay[] = [
    enrichedDay('2026-11-21'),
    enrichedDay('2026-11-22')
  ]
): ForecastView => ({
  cell: 'ezjmgt',
  coordinates: COORDINATES,
  source: 'open-meteo',
  generatedAt: '2026-11-21T00:00:00.000Z',
  expiresAt: '2026-11-21T02:00:00.000Z',
  stale: false,
  timezone: 'Europe/Madrid',
  recentDays: [{ date: '2026-11-20', min: 4, max: 12 }],
  days,
  variables,
  moonByDate: moonCalendar(
    new LunarEphemerisFake(),
    moonSelection,
    COORDINATES,
    days.map(({ date }) => ({ date, timezone: 'Europe/Madrid' }))
  )
});

describe('toWeatherForecastResponse', () => {
  it('keeps the previous day shape byte for byte without a selection', () => {
    const response = toWeatherForecastResponse(
      forecastView(EMPTY_WEATHER_VARIABLE_SELECTION)
    );

    expect(JSON.stringify(response.days[0])).toBe(
      JSON.stringify({
        date: '2026-11-21',
        temperature: { min: 5, max: 15, mean: 10 },
        precipitation: 1.5
      })
    );
  });

  it('adds only the selected variables after the existing fields', () => {
    const response = toWeatherForecastResponse(
      forecastView(new Set(['soilTemperature', 'et0']))
    );

    expect(Object.keys(response.days[0] ?? {})).toEqual([
      'date',
      'temperature',
      'precipitation',
      'et0',
      'soilTemperature'
    ]);
  });

  it('adds moon data per day when moon is selected', () => {
    const response = toWeatherForecastResponse(forecastView(new Set(['moon'])));

    expect(response.days[0]?.moon).toEqual({
      phase: 0.25,
      moonrise: '2026-11-21T14:37'
    });
  });

  it('omits available moon data when moon is not selected', () => {
    const response = toWeatherForecastResponse(
      forecastView(new Set(['et0', 'vpd']), new Set(['moon']))
    );

    expect(response.days[0]).not.toHaveProperty('moon');
  });

  it('never exposes the degree-day figure of a snapshot cached before its removal', () => {
    const snapshotOptions = { withAgronomy: true, withRetiredDegreeDays: true };
    const snapshotDays = [
      buildForecastSnapshotDay('2026-11-21', snapshotOptions),
      buildForecastSnapshotDay('2026-11-22', snapshotOptions)
    ];
    const selection = new Set(WEATHER_VARIABLES);

    const response = toWeatherForecastResponse(
      forecastView(selection, selection, snapshotDays)
    );

    for (const day of response.days) {
      expect(day).not.toHaveProperty('gdd');
      expect(day).toHaveProperty('et0');
      expect(day).toHaveProperty('leafWetness');
      expect(day).toHaveProperty('moon');
    }
  });

  it('answers the same whatever measurements the past days carry', () => {
    const view = forecastView(EMPTY_WEATHER_VARIABLE_SELECTION);
    const withMeasuredPastDays: ForecastView = {
      ...view,
      recentDays: [
        {
          date: '2026-11-20',
          min: 4,
          max: 12,
          mean: 8,
          humidHours: 9,
          precipitation: 4
        }
      ]
    };

    const response = toWeatherForecastResponse(withMeasuredPastDays);

    expect(response).toStrictEqual(toWeatherForecastResponse(view));
    expect(response).not.toHaveProperty('recentDays');
  });

  it('never exposes the humid hours of a forecast day', () => {
    const view = forecastView(new Set(WEATHER_VARIABLES));
    const withHumidHours: ForecastView = {
      ...view,
      days: view.days.map((day) => ({ ...day, humidHours: 8 }))
    };

    const response = toWeatherForecastResponse(withHumidHours);

    expect(JSON.stringify(response)).not.toContain('humidHours');
    expect(response.days[0]).toHaveProperty('leafWetness');
  });
});
