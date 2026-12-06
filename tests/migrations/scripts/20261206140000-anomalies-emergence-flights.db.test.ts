import type { Collection } from 'mongodb';

import {
  down,
  up
} from '../../../migrations/scripts/20261206140000-anomalies-emergence-flights.js';
import type {
  EmergenceFlightPrimitives,
  EmergenceThresholdPrimitives,
  PestEmergencePrimitives
} from '../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { anomalyPersistenceMapper } from '../../../src/Contexts/Agro/Anomalies/mappers/anomalyPersistenceMapper.js';
import { PestEmergenceMother } from '../../Contexts/Agro/Anomalies/domain/emergence/PestEmergenceMother.js';
import { AnomalyScenarios } from '../../Contexts/Agro/Anomalies/domain/mothers/AnomalyScenarios.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../shared/infrastructure/persistence/mongo/dbTestContext.js';

type RawAnomaly = Record<string, unknown> & {
  slug: string;
  version: number;
  emergence?: Record<string, unknown>;
};

const { startAt, peakAt, endAt } = PestEmergenceMother;

const CLOSED = [startAt(260), peakAt(360), endAt(560)];
const OPEN = [startAt(96)];

const storedWith = (
  slug: string,
  emergence: PestEmergencePrimitives
): RawAnomaly => ({
  ...anomalyPersistenceMapper.toMongoDocument(
    AnomalyScenarios.withEmergence(emergence, { slug })
  )
});

const storedInOldShape = (
  slug: string,
  thresholds: EmergenceThresholdPrimitives[]
): RawAnomaly => {
  const document = storedWith(slug, PestEmergenceMother.complete());
  const { flights: _flights, ...model } = PestEmergenceMother.complete();
  return { ...document, emergence: { ...model, thresholds } };
};

const storedWithFlights = (
  slug: string,
  flights: EmergenceFlightPrimitives[]
): RawAnomaly => storedWith(slug, PestEmergenceMother.withFlights(flights));

describe('anomalies emergence flights migration on MongoDB (db)', () => {
  let context: DbTestContext;
  let anomalies: Collection<RawAnomaly>;

  const readBySlug = async (slug: string): Promise<RawAnomaly | null> =>
    anomalies.findOne({ slug });

  const versionsBySlug = async (): Promise<Map<string, number>> => {
    const documents = await anomalies.find({}).toArray();
    return new Map(
      documents.map((document) => [document.slug, document.version])
    );
  };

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

  it('turns each old list of thresholds into a single flight with the same figures', async () => {
    await anomalies.insertMany([
      storedInOldShape('mosca-de-la-zanahoria', CLOSED),
      storedInOldShape('carpocapsa', OPEN)
    ]);
    const versionsBefore = await versionsBySlug();

    await up(context.db);

    const closed = await readBySlug('mosca-de-la-zanahoria');
    const open = await readBySlug('carpocapsa');
    expect(closed?.emergence).toMatchObject({
      flights: [{ thresholds: CLOSED }]
    });
    expect(open?.emergence).toMatchObject({ flights: [{ thresholds: OPEN }] });
    expect(closed?.emergence).not.toHaveProperty('thresholds');
    expect(open?.emergence).not.toHaveProperty('thresholds');
    expect(closed?.version).toBe(
      (versionsBefore.get('mosca-de-la-zanahoria') ?? 0) + 1
    );
    expect(closed?.metadata).toMatchObject({ updatedBy: 'system' });
  });

  it('keeps the rest of the model', async () => {
    const stored = storedInOldShape('carpocapsa', OPEN);
    await anomalies.insertOne(stored);

    await up(context.db);

    const { thresholds: _thresholds, ...model } = stored.emergence ?? {};
    const migrated = await readBySlug('carpocapsa');
    const { flights: _flights, ...rest } = migrated?.emergence ?? {};
    expect(rest).toStrictEqual(model);
  });

  it('leaves an anomaly without a model untouched', async () => {
    const withoutModel: RawAnomaly = {
      ...anomalyPersistenceMapper.toMongoDocument(
        AnomalyScenarios.domainBase({ slug: 'pulgon' })
      )
    };
    await anomalies.insertOne(withoutModel);
    const before = await readBySlug('pulgon');

    await up(context.db);

    expect(await readBySlug('pulgon')).toStrictEqual(before);
  });

  it('changes nothing when run again', async () => {
    await anomalies.insertOne(storedInOldShape('carpocapsa', OPEN));
    await up(context.db);
    const afterFirstRun = await readBySlug('carpocapsa');

    await up(context.db);

    expect(await readBySlug('carpocapsa')).toStrictEqual(afterFirstRun);
  });

  it('restores the list of thresholds of single-flight models on the way down', async () => {
    await anomalies.insertOne(storedInOldShape('carpocapsa', OPEN));
    await up(context.db);

    await down(context.db);

    const restored = await readBySlug('carpocapsa');
    expect(restored?.emergence).toMatchObject({ thresholds: OPEN });
    expect(restored?.emergence).not.toHaveProperty('flights');
  });

  it('refuses to go down while a model holds several flights, naming it, and changes nothing', async () => {
    await anomalies.insertMany([
      storedWithFlights('carpocapsa', [
        PestEmergenceMother.closedFlight(100, 150, 200),
        PestEmergenceMother.closedFlight(300, 350, 400)
      ]),
      storedWithFlights('mosca-de-la-col', [PestEmergenceMother.closedFlight()])
    ]);
    const before = await anomalies.find({}).sort({ slug: 1 }).toArray();

    await expect(down(context.db)).rejects.toThrow(/carpocapsa/);

    expect(await anomalies.find({}).sort({ slug: 1 }).toArray()).toStrictEqual(
      before
    );
  });
});
