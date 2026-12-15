import { describe, expect, it } from '@jest/globals';

import type { QueryHistoryResult } from '../../../../../src/Contexts/Weather/History/application/useCases/QueryHistory.js';
import { DailyWeatherRecord } from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { toWeatherHistoryResponse } from '../../../../../src/Contexts/Weather/History/mappers/weatherHistoryResponseMapper.js';
import {
  EMPTY_WEATHER_VARIABLE_SELECTION,
  moonCalendar,
  type WeatherVariable
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { LunarEphemerisFake } from '../../__mocks__/LunarEphemerisFake.js';
import { AgronomicMeasurementsMother } from '../../shared/domain/AgronomicMeasurementsMother.js';

const COORDINATES = { latitude: 40.416, longitude: -3.708 };

const PLANNING_SELECTION: ReadonlySet<WeatherVariable> = new Set([
  'precipitationProbability',
  'leafWetness',
  'precipitationHours',
  'photoperiod',
  'wind',
  'solarRadiation',
  'weatherCode',
  'relativeHumidity'
]);

const recordOn = (date: string, timezone?: string): DailyWeatherRecord =>
  DailyWeatherRecord.capture({
    cell: 'ezjmgt',
    date,
    coordinates: COORDINATES,
    measurements: {
      temperature: { min: 7.4, max: 20.4, mean: 13.6 },
      precipitationTotal: 0.4,
      humidHours: 7,
      agronomy: AgronomicMeasurementsMother.full()
    },
    timezone,
    source: 'archive',
    clock: () => new Date('2026-11-10T00:00:00.000Z')
  });

const historyResult = (
  variables: ReadonlySet<WeatherVariable>,
  records: DailyWeatherRecord[] = [recordOn('2026-11-01', 'Europe/Madrid')],
  moonSelection: ReadonlySet<WeatherVariable> = variables
): QueryHistoryResult => ({
  cell: 'ezjmgt',
  coordinates: COORDINATES,
  range: { from: '2026-11-01', to: '2026-11-01' },
  records,
  uncovered: [],
  variables,
  moonByDate: moonCalendar(
    new LunarEphemerisFake(),
    moonSelection,
    COORDINATES,
    records
  )
});

describe('toWeatherHistoryResponse', () => {
  it('never exposes the humid hours of a stored day', () => {
    const response = toWeatherHistoryResponse(
      historyResult(PLANNING_SELECTION)
    );

    expect(JSON.stringify(response)).not.toContain('humidHours');
  });

  it('keeps the previous day shape byte for byte without a selection', () => {
    const response = toWeatherHistoryResponse(
      historyResult(EMPTY_WEATHER_VARIABLE_SELECTION)
    );

    expect(JSON.stringify(response.days[0])).toBe(
      JSON.stringify({
        date: '2026-11-01',
        temperature: { min: 7.4, max: 20.4, mean: 13.6 },
        precipitation: 0.4
      })
    );
  });

  it('omits forecast-only variables and serves the other planning variables', () => {
    const [day] = toWeatherHistoryResponse(
      historyResult(PLANNING_SELECTION)
    ).days;
    const stored = AgronomicMeasurementsMother.stored();

    expect(day).not.toHaveProperty('precipitationProbability');
    expect(day).not.toHaveProperty('leafWetness');
    expect(day).toMatchObject({
      precipitationHours: stored.precipitationHours,
      photoperiod: stored.photoperiod,
      wind: stored.wind,
      solarRadiation: stored.solarRadiation,
      weatherCode: stored.weatherCode,
      relativeHumidity: stored.relativeHumidity
    });
  });

  it('adds moon data per day when moon is selected', () => {
    const response = toWeatherHistoryResponse(historyResult(new Set(['moon'])));

    expect(response.days[0]?.moon).toEqual({
      phase: 0.25,
      moonrise: '2026-11-01T14:37'
    });
  });

  it('serves only the phase for a record captured without a timezone', () => {
    const response = toWeatherHistoryResponse(
      historyResult(new Set(['moon']), [recordOn('2026-11-01')])
    );

    expect(response.days[0]?.moon).toEqual({ phase: 0.25 });
  });

  it('omits available moon data when moon is not selected', () => {
    const response = toWeatherHistoryResponse(
      historyResult(new Set(['et0']), undefined, new Set(['moon']))
    );

    expect(response.days[0]).not.toHaveProperty('moon');
    expect(response.days[0]?.et0).toBeDefined();
  });
});
