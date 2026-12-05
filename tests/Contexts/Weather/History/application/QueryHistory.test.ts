import { describe, expect, it, jest } from '@jest/globals';

import { QueryHistory } from '../../../../../src/Contexts/Weather/History/application/useCases/QueryHistory.js';
import type { RegisterRequestedCell } from '../../../../../src/Contexts/Weather/History/application/useCases/RegisterRequestedCell.js';
import {
  DailyWeatherRecord,
  type WeatherHistoryRepository
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import {
  CoordinatesRequiredError,
  InvalidDateRangeError
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { LunarEphemerisFake } from '../../__mocks__/LunarEphemerisFake.js';

const coordinates = { latitude: 40.4168, longitude: -3.7038 };

const recordOn = (date: string): DailyWeatherRecord =>
  DailyWeatherRecord.capture({
    cell: 'ezjmgt',
    date,
    coordinates,
    measurements: { temperature: { min: 5, max: 15 }, precipitationTotal: 1 },
    source: 'archive',
    clock: () => new Date('2026-11-01T00:00:00.000Z')
  });

const buildRepository = (
  records: DailyWeatherRecord[]
): WeatherHistoryRepository => ({
  replaceDays: jest.fn((): Promise<void> => Promise.resolve()),
  addMissingDays: jest.fn((): Promise<void> => Promise.resolve()),
  findDailyTemperatures: jest.fn(() => Promise.resolve([])),
  findDailyWeather: jest.fn(() => Promise.resolve([])),
  findInRange: jest.fn((): Promise<DailyWeatherRecord[]> =>
    Promise.resolve(records)
  )
});

const registerRequestedCell = (): RegisterRequestedCell =>
  ({
    execute: jest.fn((): Promise<void> => Promise.resolve())
  }) as unknown as RegisterRequestedCell;

const buildUseCase = (
  records: DailyWeatherRecord[],
  lunarEphemeris: LunarEphemerisFake = new LunarEphemerisFake()
): QueryHistory =>
  new QueryHistory({
    weatherHistoryRepository: buildRepository(records),
    registerRequestedCell: registerRequestedCell(),
    weatherHistoryMaxRangeDays: 366,
    weatherGeohashPrecision: 6,
    lunarEphemeris,
    logger: fakeLogger()
  });

describe('QueryHistory', () => {
  it('returns stored days and reports the gaps inside the range as uncovered', async () => {
    const queryHistory = buildUseCase([
      recordOn('2026-10-01'),
      recordOn('2026-10-02'),
      recordOn('2026-10-05')
    ]);

    const result = await queryHistory.execute({
      ...coordinates,
      from: '2026-10-01',
      to: '2026-10-05'
    });

    expect(result.records.map((record) => record.date)).toEqual([
      '2026-10-01',
      '2026-10-02',
      '2026-10-05'
    ]);
    expect(result.uncovered).toEqual([
      { from: '2026-10-03', to: '2026-10-04' }
    ]);
  });

  it('reports the whole range as uncovered when nothing is stored', async () => {
    const queryHistory = buildUseCase([]);

    const result = await queryHistory.execute({
      ...coordinates,
      from: '2026-10-01',
      to: '2026-10-03'
    });

    expect(result.records).toHaveLength(0);
    expect(result.uncovered).toEqual([
      { from: '2026-10-01', to: '2026-10-03' }
    ]);
  });

  it('rejects a request without coordinates', async () => {
    const queryHistory = buildUseCase([]);

    await expect(
      queryHistory.execute({ from: '2026-10-01', to: '2026-10-03' })
    ).rejects.toBeInstanceOf(CoordinatesRequiredError);
  });

  it('rejects an invalid range', async () => {
    const queryHistory = buildUseCase([]);

    await expect(
      queryHistory.execute({
        ...coordinates,
        from: '2026-10-05',
        to: '2026-10-01'
      })
    ).rejects.toBeInstanceOf(InvalidDateRangeError);
  });

  it('propagates the variable selection to the result', async () => {
    const queryHistory = buildUseCase([recordOn('2026-10-01')]);

    const result = await queryHistory.execute({
      ...coordinates,
      from: '2026-10-01',
      to: '2026-10-01',
      variables: new Set(['et0', 'leafWetness'])
    });

    expect([...result.variables]).toEqual(['et0', 'leafWetness']);
  });

  it('defaults to an empty selection and computes no moon data', async () => {
    const ephemeris = new LunarEphemerisFake();
    const queryHistory = buildUseCase([recordOn('2026-10-01')], ephemeris);

    const result = await queryHistory.execute({
      ...coordinates,
      from: '2026-10-01',
      to: '2026-10-01'
    });

    expect(result.variables.size).toBe(0);
    expect(result.moonByDate.size).toBe(0);
    expect(ephemeris.totalCalls).toBe(0);
  });

  it('computes the moon phase per stored day without rise times when no timezone was captured', async () => {
    const ephemeris = new LunarEphemerisFake();
    const queryHistory = buildUseCase(
      [recordOn('2026-10-01'), recordOn('2026-10-02')],
      ephemeris
    );

    const result = await queryHistory.execute({
      ...coordinates,
      from: '2026-10-01',
      to: '2026-10-02',
      variables: new Set(['moon'])
    });

    expect(result.moonByDate.get('2026-10-01')).toEqual({ phase: 0.25 });
    expect(ephemeris.riseSetCalls).toEqual([]);
  });
});
