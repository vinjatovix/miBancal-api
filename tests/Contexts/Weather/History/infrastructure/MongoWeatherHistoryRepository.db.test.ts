import { asClass } from 'awilix';
import type { Db } from 'mongodb';

import { up } from '../../../../../migrations/scripts/20261120120000-create-weather-collections.js';
import {
  DailyWeatherRecord,
  type WeatherHistoryRepository
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { MongoWeatherHistoryRepository } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/MongoWeatherHistoryRepository.js';
import type { MongoDailyWeatherDocument } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/types/MongoWeatherDocuments.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { AgronomicMeasurementsMother } from '../../shared/domain/AgronomicMeasurementsMother.js';

const CELL = 'ezjmgt';
const coordinates = { latitude: 40.4168, longitude: -3.7038 };

const record = (
  date: string,
  measurements: Parameters<
    typeof DailyWeatherRecord.capture
  >[0]['measurements'],
  timezone?: string
): DailyWeatherRecord =>
  DailyWeatherRecord.capture({
    cell: CELL,
    date,
    coordinates,
    measurements,
    timezone,
    source: 'archive',
    clock: () => new Date('2026-11-01T00:00:00.000Z')
  });

describe('MongoWeatherHistoryRepository (integration)', () => {
  let context: DbTestContext;
  let db: Db;
  let repository: WeatherHistoryRepository;

  const weatherDaily = () =>
    db.collection<MongoDailyWeatherDocument>('weather_daily');

  beforeAll(async () => {
    context = await createDbTestContext({
      weatherHistoryRepository: asClass(
        MongoWeatherHistoryRepository
      ).singleton()
    });
    db = context.db;
    await up(db);
    repository = context.container.resolve<WeatherHistoryRepository>(
      'weatherHistoryRepository'
    );
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('returns in-range records ascending by date', async () => {
    await repository.replaceDays([
      record('2026-10-03', { temperature: { max: 17 } })
    ]);
    await repository.replaceDays([
      record('2026-10-01', { temperature: { max: 15 } })
    ]);
    await repository.replaceDays([
      record('2026-10-02', { temperature: { max: 16 } })
    ]);

    const found = await repository.findInRange(
      CELL,
      '2026-10-01',
      '2026-10-03'
    );

    expect(found.map((item) => item.date)).toEqual([
      '2026-10-01',
      '2026-10-02',
      '2026-10-03'
    ]);
  });

  it('replaces a stored day in place for the same cell and date without duplicating', async () => {
    await repository.replaceDays([
      record('2026-10-01', { temperature: { max: 15 } })
    ]);
    await repository.replaceDays([
      record('2026-10-01', { temperature: { max: 20 } })
    ]);

    const stored = await db
      .collection<MongoDailyWeatherDocument>('weather_daily')
      .countDocuments({ cell: CELL });
    const found = await repository.findInRange(
      CELL,
      '2026-10-01',
      '2026-10-01'
    );

    expect(stored).toBe(1);
    expect(found[0]?.temperature.max).toBe(20);
  });

  it('never stores a null measurement field', async () => {
    await repository.replaceDays([
      record('2026-10-01', { temperature: { max: 16 } })
    ]);

    const document = await db
      .collection<MongoDailyWeatherDocument>('weather_daily')
      .findOne({ _id: `${CELL}:2026-10-01` });

    expect(document).not.toBeNull();
    expect(document).not.toHaveProperty('precipitationTotal');
    expect(document?.temperature).toEqual({ max: 16 });
    expect(JSON.stringify(document)).not.toContain('null');
  });

  it('round-trips a record with agronomic measurements and timezone', async () => {
    const agronomy = AgronomicMeasurementsMother.stored();
    await repository.replaceDays([
      record(
        '2026-10-01',
        { temperature: { max: 16 }, agronomy },
        'Europe/Madrid'
      )
    ]);

    const [found] = await repository.findInRange(
      CELL,
      '2026-10-01',
      '2026-10-01'
    );
    const document = await db
      .collection<MongoDailyWeatherDocument>('weather_daily')
      .findOne({ _id: `${CELL}:2026-10-01` });

    expect(found?.agronomy).toEqual(agronomy);
    expect(found?.timezone).toBe('Europe/Madrid');
    expect(JSON.stringify(document)).not.toContain('null');
  });

  it('replaces the whole record so a re-capture leaves no stale fields', async () => {
    await repository.replaceDays([
      record(
        '2026-10-01',
        {
          temperature: { max: 16 },
          precipitationTotal: 2,
          agronomy: AgronomicMeasurementsMother.stored()
        },
        'Europe/Madrid'
      )
    ]);
    await repository.replaceDays([
      record('2026-10-01', { temperature: { max: 18 } })
    ]);

    const document = await db
      .collection<MongoDailyWeatherDocument>('weather_daily')
      .findOne({ _id: `${CELL}:2026-10-01` });

    expect(document).not.toHaveProperty('agronomy');
    expect(document).not.toHaveProperty('timezone');
    expect(document).not.toHaveProperty('precipitationTotal');
    expect(document?.temperature).toEqual({ max: 18 });
  });

  it('stores a whole chunk of new days at once', async () => {
    await repository.replaceDays([
      record('2026-10-01', { temperature: { max: 15 } }),
      record('2026-10-02', { temperature: { max: 16 } }),
      record('2026-10-03', { temperature: { max: 17 } })
    ]);

    const found = await repository.findInRange(
      CELL,
      '2026-10-01',
      '2026-10-03'
    );

    expect(found.map((item) => item.temperature.max)).toEqual([15, 16, 17]);
  });

  it('adds missing days and never changes a stored one', async () => {
    await repository.replaceDays([
      record(
        '2026-10-02',
        {
          temperature: { max: 16 },
          agronomy: AgronomicMeasurementsMother.stored()
        },
        'Europe/Madrid'
      )
    ]);
    const before = await weatherDaily().findOne({ _id: `${CELL}:2026-10-02` });

    await repository.addMissingDays([
      record('2026-10-01', { temperature: { max: 10 } }),
      record('2026-10-02', { temperature: { max: 99 } }),
      record('2026-10-03', { temperature: { max: 12 } })
    ]);

    const after = await weatherDaily().findOne({ _id: `${CELL}:2026-10-02` });
    const found = await repository.findInRange(
      CELL,
      '2026-10-01',
      '2026-10-03'
    );
    expect(after).toEqual(before);
    expect(found.map((item) => item.temperature.max)).toEqual([10, 16, 12]);
    expect(found[0]?.agronomy).toBeUndefined();
  });

  it('reads only the dates and temperatures of the stored days in range, by date', async () => {
    await repository.replaceDays([
      record(
        '2026-10-03',
        {
          temperature: { min: 7, max: 17, mean: 12 },
          precipitationTotal: 3,
          agronomy: AgronomicMeasurementsMother.stored()
        },
        'Europe/Madrid'
      ),
      record('2026-10-01', { temperature: { min: 5, max: 15 } }),
      record('2026-10-02', { temperature: { max: 16 }, precipitationTotal: 1 }),
      record('2026-10-04', { temperature: { min: 8, max: 18 } })
    ]);

    const samples = await repository.findDailyTemperatures(
      CELL,
      '2026-10-01',
      '2026-10-03'
    );

    expect(samples).toStrictEqual([
      { date: '2026-10-01', min: 5, max: 15 },
      { date: '2026-10-02', max: 16 },
      { date: '2026-10-03', min: 7, max: 17 }
    ]);
  });

  it('reads the dates, temperatures, humid hours and precipitation of the stored days in range, by date', async () => {
    await repository.replaceDays([
      record(
        '2026-10-03',
        {
          temperature: { min: 7, max: 17, mean: 12 },
          precipitationTotal: 3,
          humidHours: 9,
          agronomy: AgronomicMeasurementsMother.stored()
        },
        'Europe/Madrid'
      ),
      record('2026-10-01', { temperature: { min: 5, max: 15, mean: 10 } }),
      record('2026-10-02', { temperature: { max: 16 }, precipitationTotal: 1 }),
      record('2026-10-04', { temperature: { min: 8, max: 18, mean: 13 } })
    ]);

    const samples = await repository.findDailyWeather(
      CELL,
      '2026-10-01',
      '2026-10-03'
    );

    expect(samples).toStrictEqual([
      { date: '2026-10-01', min: 5, max: 15, mean: 10 },
      { date: '2026-10-02', max: 16, precipitation: 1 },
      {
        date: '2026-10-03',
        min: 7,
        max: 17,
        mean: 12,
        humidHours: 9,
        precipitation: 3
      }
    ]);
  });

  it('keeps the humid hours of a day through a replace and a range read', async () => {
    await repository.replaceDays([
      record('2026-10-05', {
        temperature: { min: 6, max: 16 },
        humidHours: 0
      }),
      record('2026-10-06', { temperature: { min: 6, max: 16 }, humidHours: 14 })
    ]);

    const days = await repository.findInRange(CELL, '2026-10-05', '2026-10-06');

    expect(days.map(({ humidHours }) => humidHours)).toStrictEqual([0, 14]);
  });

  it('does nothing with an empty list of days', async () => {
    await repository.replaceDays([]);
    await repository.addMissingDays([]);

    expect(await weatherDaily().countDocuments({})).toBe(0);
  });
});
