import { asClass } from 'awilix';
import type { Db } from 'mongodb';

import { up } from '../../../../../migrations/scripts/20261120120000-create-weather-collections.js';
import {
  ArchiveHorizon,
  WEATHER_MEASUREMENT_SET,
  WeatherCell,
  type WeatherCellRepository
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { MongoWeatherCellRepository } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/MongoWeatherCellRepository.js';
import type { MongoWeatherCellDocument } from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/types/MongoWeatherDocuments.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { WeatherCellMother } from '../domain/WeatherCellMother.js';

const CELL = 'ezjmgt';
const coordinates = { latitude: 40.4168, longitude: -3.7038 };
const HORIZON = ArchiveHorizon.at(new Date('2026-11-25T08:00:00.000Z'));

const storedDocument = (): MongoWeatherCellDocument => ({
  _id: CELL,
  coordinates,
  firstRequestedAt: new Date('2026-11-01T10:00:00.000Z'),
  lastRequestedAt: new Date('2026-11-20T10:00:00.000Z'),
  coveredFrom: '2025-11-21',
  coveredTo: '2026-11-20',
  lastBackfillAt: new Date('2026-11-21T06:00:00.000Z'),
  measurementSet: WEATHER_MEASUREMENT_SET
});

describe('MongoWeatherCellRepository (integration)', () => {
  let context: DbTestContext;
  let db: Db;
  let repository: WeatherCellRepository;

  const cellsCollection = () =>
    db.collection<MongoWeatherCellDocument>('weather_cells');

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

  it('saves the coverage of a cell after a completed chunk', async () => {
    const registeredAt = new Date('2026-11-01T10:00:00.000Z');
    const completedAt = new Date('2026-11-25T09:00:00.000Z');
    await repository.register({ cell: CELL, coordinates, now: registeredAt });
    const [cell] = await repository.findAll();
    const chunk = cell?.nextChunk('firstYear', HORIZON, 90);
    if (cell === undefined || chunk === undefined) {
      throw new TypeError('a registered cell needs its first year');
    }
    cell.completeChunk(chunk, completedAt);

    await repository.saveCoverage(cell);

    const document = await cellsCollection().findOne({ _id: CELL });
    expect(document).toEqual({
      _id: CELL,
      coordinates,
      firstRequestedAt: registeredAt,
      lastRequestedAt: registeredAt,
      coveredFrom: chunk.from,
      coveredTo: chunk.to,
      measurementSet: WEATHER_MEASUREMENT_SET,
      lastBackfillAt: completedAt
    });
  });

  it('saves how far back the extension has reached', async () => {
    await cellsCollection().insertOne(storedDocument());
    const cell = WeatherCellMother.midExtension(HORIZON, '2024-01-01', {
      cell: CELL
    });

    await repository.saveCoverage(cell);

    const document = await cellsCollection().findOne({ _id: CELL });
    expect(document?.extendedFrom).toBe('2024-01-01');
  });

  it('removes both re-capture cursors once the re-capture has ended', async () => {
    await cellsCollection().insertOne({
      ...storedDocument(),
      measurementSet: 1,
      recapturedTo: '2026-10-01',
      recapturedFrom: '2025-01-01'
    });
    const cell = WeatherCellMother.withCompleteFirstYear(HORIZON, {
      cell: CELL
    });

    await repository.saveCoverage(cell);

    const document = await cellsCollection().findOne({ _id: CELL });
    expect(document).not.toHaveProperty('recapturedTo');
    expect(document).not.toHaveProperty('recapturedFrom');
    expect(document?.measurementSet).toBe(WEATHER_MEASUREMENT_SET);
    expect(JSON.stringify(document)).not.toContain('null');
  });

  it('keeps the backward cursor and drops the forward one while the re-capture is in progress', async () => {
    await cellsCollection().insertOne({
      ...storedDocument(),
      recapturedTo: '2026-10-01'
    });
    const cell = WeatherCell.fromPrimitives({
      ...WeatherCellMother.midRecapture(HORIZON, '2026-06-30').toPrimitives(),
      cell: CELL
    });

    await repository.saveCoverage(cell);

    const document = await cellsCollection().findOne({ _id: CELL });
    expect(document?.recapturedFrom).toBe('2026-06-30');
    expect(document).not.toHaveProperty('recapturedTo');
    expect(document?.measurementSet).toBe(2);
  });

  it('never moves the request timestamps when it saves coverage', async () => {
    const stored = storedDocument();
    await cellsCollection().insertOne(stored);
    const cell = WeatherCellMother.withFiveYearHistory(HORIZON, {
      cell: CELL,
      firstRequestedAt: new Date('2020-01-01T00:00:00.000Z')
    });

    await repository.saveCoverage(cell);

    const document = await cellsCollection().findOne({ _id: CELL });
    expect(document?.firstRequestedAt).toEqual(stored.firstRequestedAt);
    expect(document?.lastRequestedAt).toEqual(stored.lastRequestedAt);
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

    expect(found?.toPrimitives()).not.toHaveProperty('measurementSet');
    expect(found?.toPrimitives().coveredTo).toBe('2026-10-27');
    expect(found?.needs('recapture', ArchiveHorizon.at(backfilledAt))).toBe(
      true
    );
  });

  it('reads stored cells as weather cells carrying their extension and re-capture progress', async () => {
    const backfilledAt = new Date('2026-11-01T10:00:00.000Z');
    await db.collection<MongoWeatherCellDocument>('weather_cells').insertOne({
      _id: CELL,
      coordinates,
      firstRequestedAt: backfilledAt,
      lastRequestedAt: backfilledAt,
      coveredFrom: '2025-11-01',
      coveredTo: '2026-10-27',
      lastBackfillAt: backfilledAt,
      measurementSet: 2,
      extendedFrom: '2024-01-01',
      recapturedFrom: '2025-02-01'
    });

    const [found] = await repository.findAll();

    expect(found).toBeInstanceOf(WeatherCell);
    expect(found?.toPrimitives()).toEqual(
      expect.objectContaining({
        extendedFrom: '2024-01-01',
        recapturedFrom: '2025-02-01'
      })
    );
  });

  it('omits extension and re-capture progress that was never stored', async () => {
    await repository.register({
      cell: CELL,
      coordinates,
      now: new Date('2026-11-01T10:00:00.000Z')
    });

    const [found] = await repository.findAll();

    expect(found).toBeInstanceOf(WeatherCell);
    expect(found?.toPrimitives()).not.toHaveProperty('extendedFrom');
    expect(found?.toPrimitives()).not.toHaveProperty('recapturedFrom');
    expect(JSON.stringify(found?.toPrimitives())).not.toContain('null');
  });
});
