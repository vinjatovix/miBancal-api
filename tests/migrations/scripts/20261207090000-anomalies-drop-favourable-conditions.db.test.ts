import type { Collection } from 'mongodb';

import { up } from '../../../migrations/scripts/20261207090000-anomalies-drop-favourable-conditions.js';
import { anomalyPersistenceMapper } from '../../../src/Contexts/Agro/Anomalies/mappers/anomalyPersistenceMapper.js';
import { AnomalyScenarios } from '../../Contexts/Agro/Anomalies/domain/mothers/AnomalyScenarios.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../shared/infrastructure/persistence/mongo/dbTestContext.js';

type RawAnomaly = Record<string, unknown> & {
  slug: string;
  version: number;
  metadata: Record<string, unknown>;
};

const OLD_BLOCK = {
  temperature: { min: 15, max: 25 },
  humidity: { min: 85 },
  consecutiveDays: 2,
  approximate: true
};

const stored = (slug: string): RawAnomaly => ({
  ...anomalyPersistenceMapper.toMongoDocument(
    AnomalyScenarios.domainBase({ slug, category: 'disease' })
  )
});

const storedWithOldBlock = (slug: string): RawAnomaly => ({
  ...stored(slug),
  favourableConditions: OLD_BLOCK
});

const hasNull = (value: unknown): boolean => {
  if (value === null) return true;
  if (typeof value !== 'object' || value instanceof Date) return false;
  return Object.values(value).some(hasNull);
};

describe('anomalies drop favourable conditions migration on MongoDB (db)', () => {
  let context: DbTestContext;
  let anomalies: Collection<RawAnomaly>;

  const readBySlug = async (slug: string): Promise<RawAnomaly | null> =>
    anomalies.findOne({ slug });

  beforeAll(async () => {
    context = await createDbTestContext();
    anomalies = context.db.collection<RawAnomaly>('anomalies');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('removes the old block, raises the version once and stamps the system user', async () => {
    const before = storedWithOldBlock('mildiu');
    await anomalies.insertOne(before);

    await up(context.db);

    const migrated = await readBySlug('mildiu');
    expect(migrated).not.toHaveProperty('favourableConditions');
    expect(migrated?.version).toBe(before.version + 1);
    expect(migrated?.metadata).toMatchObject({ updatedBy: 'system' });
    expect(hasNull(migrated)).toBe(false);
  });

  it('changes nothing when run again', async () => {
    await anomalies.insertOne(storedWithOldBlock('mildiu'));
    await up(context.db);
    const afterFirstRun = await readBySlug('mildiu');

    await up(context.db);

    expect(await readBySlug('mildiu')).toStrictEqual(afterFirstRun);
  });

  it('leaves an anomaly without the old block untouched', async () => {
    await anomalies.insertOne(stored('pulgon'));
    const before = await readBySlug('pulgon');

    await up(context.db);

    expect(await readBySlug('pulgon')).toStrictEqual(before);
  });
});
