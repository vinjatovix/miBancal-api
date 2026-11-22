import { asClass } from 'awilix';
import type { Db } from 'mongodb';

import { up } from '../../../../../migrations/scripts/20261120120000-create-weather-collections.js';
import {
  needsFullRecapture,
  WEATHER_MEASUREMENT_SET,
  type WeatherCellRepository
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { MongoWeatherCellRepository } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/MongoWeatherCellRepository.js';
import type { MongoWeatherCellDocument } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/types/MongoWeatherDocuments.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';

const CELL = 'ezjmgt';
const coordinates = { latitude: 40.4168, longitude: -3.7038 };

describe('MongoWeatherCellRepository (integration)', () => {
  let context: DbTestContext;
  let db: Db;
  let repository: WeatherCellRepository;

  beforeAll(async () => {
    context = await createDbTestContext({
      weatherCellRepository: asClass(MongoWeatherCellRepository).singleton()
    });
    db = context.db;
    await up(db);
    repository = context.container.resolve<WeatherCellRepository>(
      'weatherCellRepository'
    );
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('sets coordinates and both timestamps on first registration', async () => {
    const now = new Date('2026-11-01T10:00:00.000Z');

    await repository.register({ cell: CELL, coordinates, now });

    const document = await db
      .collection<MongoWeatherCellDocument>('weather_cells')
      .findOne({ _id: CELL });
    expect(document?.coordinates).toEqual(coordinates);
    expect(document?.firstRequestedAt).toEqual(now);
    expect(document?.lastRequestedAt).toEqual(now);
  });

  it('refreshes lastRequestedAt without duplicating or moving firstRequestedAt', async () => {
    const first = new Date('2026-11-01T10:00:00.000Z');
    const later = new Date('2026-11-02T10:00:00.000Z');

    await repository.register({ cell: CELL, coordinates, now: first });
    await repository.register({ cell: CELL, coordinates, now: later });

    const count = await db
      .collection<MongoWeatherCellDocument>('weather_cells')
      .countDocuments({ _id: CELL });
    const document = await db
      .collection<MongoWeatherCellDocument>('weather_cells')
      .findOne({ _id: CELL });

    expect(count).toBe(1);
    expect(document?.firstRequestedAt).toEqual(first);
    expect(document?.lastRequestedAt).toEqual(later);
  });

  it('persists the measurement set when a cell is marked as backfilled', async () => {
    const now = new Date('2026-11-01T10:00:00.000Z');
    await repository.register({ cell: CELL, coordinates, now });

    await repository.markBackfilled({
      cell: CELL,
      coveredFrom: '2025-11-01',
      coveredTo: '2026-10-27',
      measurementSet: WEATHER_MEASUREMENT_SET,
      now
    });

    const [found] = await repository.findAll();
    expect(found?.measurementSet).toBe(WEATHER_MEASUREMENT_SET);
    expect(found?.coveredTo).toBe('2026-10-27');
  });

  it('reads a cell backfilled before measurement sets existed as due for a full re-capture', async () => {
    const backfilledAt = new Date('2026-11-01T10:00:00.000Z');
    await db.collection<MongoWeatherCellDocument>('weather_cells').insertOne({
      _id: CELL,
      coordinates,
      firstRequestedAt: backfilledAt,
      lastRequestedAt: backfilledAt,
      coveredFrom: '2025-11-01',
      coveredTo: '2026-10-27',
      lastBackfillAt: backfilledAt
    });

    const [found] = await repository.findAll();

    expect(found).not.toHaveProperty('measurementSet');
    expect(found?.coveredTo).toBe('2026-10-27');
    expect(found !== undefined && needsFullRecapture(found)).toBe(true);
  });
});
