import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  Coordinates,
  GeographicCell
} from '../../../../../src/Contexts/shared/domain/spatial/index.js';
import { CellClimatologyMother } from '../../Climatology/domain/CellClimatologyMother.js';
import {
  ForecastProviderFake,
  type ForecastProviderFakeOptions
} from '../../Forecast/__mocks__/ForecastProviderFake.js';
import { buildForecastSnapshot } from '../../Forecast/__seeders__/forecastSnapshotSeeder.js';
import { DailyWeatherRecordMother } from '../../History/domain/DailyWeatherRecordMother.js';
import {
  clockAt,
  OUTLOOK_PRECISION,
  temperatureOutlookFixture as fixture
} from '../__mocks__/temperatureOutlookFixture.js';

const MADRID = { latitude: 40.4168, longitude: -3.7038 };
const CELL = GeographicCell.fromCoordinates(
  Coordinates.fromPrimitives(MADRID),
  OUTLOOK_PRECISION
).value;

const providerAt = (
  options: ForecastProviderFakeOptions
): ForecastProviderFake => new ForecastProviderFake(options);

describe('GetTemperatureOutlook', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("takes today from the forecast's time zone after UTC midnight", async () => {
    const { outlook } = fixture(
      providerAt({ firstDay: '2026-06-11', timezone: 'Europe/Madrid' }),
      clockAt('2026-06-10T22:30:00Z')
    );

    const result = await outlook.execute(MADRID);

    expect(result.today).toBe('2026-06-11');
    expect(result.forecast[0]?.date).toBe('2026-06-11');
  });

  it('counts the days of a forecast cached before midnight as past days', async () => {
    const { cache, outlook } = fixture(
      undefined,
      clockAt('2026-06-12T08:00:00Z')
    );
    const snapshot = buildForecastSnapshot({
      cell: CELL,
      coordinates: MADRID,
      freshness: 'fresh',
      timezone: 'UTC',
      dayAnchor: Date.parse('2026-06-11T08:00:00Z')
    });
    cache.seed(`weather:forecast:v3:${CELL}`, snapshot);

    const result = await outlook.execute({ ...MADRID, from: '2026-06-09' });

    expect(result.today).toBe('2026-06-12');
    expect(result.past.map(({ date }) => date)).toEqual(['2026-06-11']);
    expect(result.forecast[0]?.date).toBe('2026-06-12');
  });

  it('reads stored days only when a past day is asked', async () => {
    const { history, outlook } = fixture(
      providerAt({ timezone: 'UTC' }),
      clockAt('2026-06-10T08:00:00Z')
    );
    const read = jest.spyOn(history, 'findDailyTemperatures');

    await outlook.execute(MADRID);
    await outlook.execute({ ...MADRID, from: '2026-06-10' });

    expect(read).not.toHaveBeenCalled();
  });

  it('merges stored days with the recent past days of the forecast', async () => {
    const { history, outlook } = fixture(
      providerAt({
        timezone: 'UTC',
        recentDays: [
          { date: '2026-06-08', min: 1, max: 2 },
          { date: '2026-06-09', min: 3, max: 4 }
        ]
      }),
      clockAt('2026-06-10T08:00:00Z')
    );
    await history.replaceDays(
      DailyWeatherRecordMother.between({
        cell: CELL,
        from: '2026-06-06',
        to: '2026-06-08'
      })
    );

    const result = await outlook.execute({ ...MADRID, from: '2026-06-06' });

    expect(result.past).toEqual([
      { date: '2026-06-06', min: 8, max: 18 },
      { date: '2026-06-07', min: 8, max: 18 },
      { date: '2026-06-08', min: 8, max: 18 },
      { date: '2026-06-09', min: 3, max: 4 }
    ]);
  });

  it('holds the provider days from today on as the forecast', async () => {
    const { outlook } = fixture(
      providerAt({ timezone: 'UTC' }),
      clockAt('2026-06-10T08:00:00Z')
    );

    const result = await outlook.execute(MADRID);

    expect(result.forecast).toHaveLength(16);
    expect(result.forecast.every(({ date }) => date >= '2026-06-10')).toBe(
      true
    );
  });

  it('continues without a forecast when the provider is down and nothing is cached', async () => {
    const { history, logger, outlook } = fixture(
      new ForecastProviderFake().becomeUnavailable(),
      clockAt('2026-06-10T23:30:00Z')
    );
    await history.replaceDays(
      DailyWeatherRecordMother.between({
        cell: CELL,
        from: '2026-06-08',
        to: '2026-06-09'
      })
    );

    const result = await outlook.execute({ ...MADRID, from: '2026-06-08' });

    expect(result.today).toBe('2026-06-10');
    expect(result.forecast).toEqual([]);
    expect(result.past.map(({ date }) => date)).toEqual([
      '2026-06-08',
      '2026-06-09'
    ]);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining(CELL));
  });

  it('adds the typical temperatures once the cell has a climatology', async () => {
    const { climatologies, outlook } = fixture(
      undefined,
      clockAt('2026-06-10T08:00:00Z')
    );

    const before = await outlook.execute(MADRID);
    await climatologies.save(CellClimatologyMother.computed({ cell: CELL }));
    const after = await outlook.execute(MADRID);

    expect(before).not.toHaveProperty('typical');
    expect(after.typical?.typicalOn('2026-06-10')).toMatchObject({
      min: 5,
      max: 15
    });
  });

  it('rejects invalid coordinates', async () => {
    const { outlook } = fixture();

    await expect(
      outlook.execute({ latitude: 120, longitude: 0 })
    ).rejects.toBeInstanceOf(InvalidArgumentException);
  });

  it('registers the cell as a forecast request does', async () => {
    const { registration, outlook } = fixture(
      undefined,
      clockAt('2026-06-10T08:00:00Z')
    );

    await outlook.execute(MADRID);

    expect(registration.registered).toEqual([CELL]);
  });
});
