import { asClass } from 'awilix';
import type { Db } from 'mongodb';

import { up } from '../../../../../migrations/scripts/20261125120000-create-weather-climatology-collections.js';
import type { CellClimatologyRepository } from '../../../../../src/Contexts/Weather/Climatology/domain/index.js';
import { MongoCellClimatologyRepository } from '../../../../../src/Contexts/Weather/Climatology/infrastructure/persistence/MongoCellClimatologyRepository.js';
import type { MongoClimatologyDocument } from '../../../../../src/Contexts/Weather/Climatology/infrastructure/persistence/types/MongoClimatologyDocument.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { CellClimatologyMother } from '../domain/CellClimatologyMother.js';

const COLLECTION = 'weather_climatology';
const CELL = 'ezjmgt';

describe('MongoCellClimatologyRepository (integration)', () => {
  let context: DbTestContext;
  let db: Db;
  let repository: CellClimatologyRepository;

  beforeAll(async () => {
    context = await createDbTestContext({
      cellClimatologyRepository: asClass(
        MongoCellClimatologyRepository
      ).singleton()
    });
    db = context.db;
    await up(db);
    repository = context.container.resolve<CellClimatologyRepository>(
      'cellClimatologyRepository'
    );
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('keeps one table per cell, replaced whole by the newer one', async () => {
    await repository.save(CellClimatologyMother.computed({ cell: CELL }));
    const newer = CellClimatologyMother.computed({
      cell: CELL,
      period: { from: '2022-11-21', to: '2027-11-20' },
      computedAt: new Date('2027-11-25T09:00:00.000Z'),
      min: 6,
      max: 16
    });

    await repository.save(newer);

    const documents = await db.collection(COLLECTION).find({}).toArray();
    const found = await repository.findByCell(CELL);
    expect(documents).toHaveLength(1);
    expect(found?.period).toEqual({ from: '2022-11-21', to: '2027-11-20' });
    expect(found?.days[0]?.min).toBeCloseTo(6, 10);
  });

  it('reads a table by cell with its 366 days in calendar order', async () => {
    const climatology = CellClimatologyMother.computed({ cell: CELL });
    await repository.save(climatology);

    const found = await repository.findByCell(CELL);

    expect(found?.toPrimitives()).toEqual(climatology.toPrimitives());
    expect(found?.days).toHaveLength(366);
    expect(found?.days[0]).toEqual(
      expect.objectContaining({ month: 1, day: 1 })
    );
    expect(found?.days[365]).toEqual(
      expect.objectContaining({ month: 12, day: 31 })
    );
  });

  it('finds no table for an unknown cell', async () => {
    await expect(repository.findByCell('unknown')).resolves.toBeUndefined();
  });

  it('lists when each table was computed', async () => {
    const first = new Date('2026-11-25T09:00:00.000Z');
    const second = new Date('2026-06-01T09:00:00.000Z');
    await repository.save(
      CellClimatologyMother.computed({ cell: 'ezjmgt', computedAt: first })
    );
    await repository.save(
      CellClimatologyMother.computed({ cell: 'ezjmgu', computedAt: second })
    );

    const computedAt = await repository.findComputedAtByCell();

    expect(computedAt).toEqual(
      new Map([
        ['ezjmgt', first],
        ['ezjmgu', second]
      ])
    );
  });

  it('stores no null field', async () => {
    await repository.save(CellClimatologyMother.computed({ cell: CELL }));

    const document = await db
      .collection<MongoClimatologyDocument>(COLLECTION)
      .findOne({ _id: CELL });

    expect(
      Object.keys(document ?? {}).sort((a, b) => a.localeCompare(b))
    ).toEqual(['_id', 'computedAt', 'days', 'period']);
    expect(JSON.stringify(document)).not.toContain('null');
  });
});
