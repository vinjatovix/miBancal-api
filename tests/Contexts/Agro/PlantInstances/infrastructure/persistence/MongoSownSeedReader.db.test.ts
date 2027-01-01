import { asClass } from 'awilix';
import type { Db } from 'mongodb';

import { up as createPlantInstances } from '../../../../../../migrations/scripts/20261005140000-create-plant-instances-collection.js';
import { up as indexSeedLots } from '../../../../../../migrations/scripts/20261212121000-plant-instances-seed-lot-index.js';
import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { BoughtSeedling } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/value-objects/index.js';
import { MongoSownSeedReader } from '../../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoSownSeedReader.js';
import type { MongoPlantInstanceDocument } from '../../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/types/MongoPlantInstanceDocument.js';
import { plantInstancePersistenceMapper } from '../../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../../domain/mothers/TransplantRecordMother.js';

let context: DbTestContext;
let reader: MongoSownSeedReader;
let db: Db;

const crops = () =>
  db.collection<MongoPlantInstanceDocument>('plant_instances');

const store = async (...stored: PlantInstance[]): Promise<void> => {
  await crops().insertMany(
    stored.map((crop) => plantInstancePersistenceMapper.toMongoDocument(crop))
  );
};

describe('MongoSownSeedReader', () => {
  const userId = randomUserId();
  const seedLotId = randomSeedLotId();
  const fromLot = (
    overrides: Parameters<typeof PlantInstanceMother.sownFromLot>[0] = {}
  ): PlantInstance =>
    PlantInstanceMother.sownFromLot({ userId, seedLotId, ...overrides });

  beforeAll(async () => {
    context = await createDbTestContext({
      sownSeedReader: asClass(MongoSownSeedReader).singleton()
    });
    db = context.db;
    reader = context.container.resolve<MongoSownSeedReader>('sownSeedReader');
  });

  beforeEach(async () => {
    await context.reset();
    await createPlantInstances(db);
    await indexSeedLots(db);
  });

  afterAll(async () => {
    await context.close();
  });

  it('returns the owner crops of the lot and leaves out mistakes, other lots and other users', async () => {
    const sown = fromLot();
    const thinned = PlantInstanceMother.removedWith(
      CropEndReason.THINNED,
      undefined,
      { userId, seedLotId }
    );
    await store(
      sown,
      thinned,
      PlantInstanceMother.removedWith(CropEndReason.MISTAKE, undefined, {
        userId,
        seedLotId
      }),
      PlantInstanceMother.sownFromLot({ userId }),
      PlantInstanceMother.sownFromLot({ seedLotId }),
      PlantInstanceMother.create({ userId })
    );

    const seeds = await reader.findSownFromLot(seedLotId, userId);

    expect(
      seeds.map(({ id }) => id).sort((a, b) => a.localeCompare(b))
    ).toEqual([sown.id, thinned.id].sort((a, b) => a.localeCompare(b)));
    expect(seeds.find(({ id }) => id === thinned.id)).toMatchObject({
      removed: true,
      endReason: 'thinned'
    });
  });

  it('leaves out a bought seedling stored with the lot', async () => {
    const bought = plantInstancePersistenceMapper.toMongoDocument(
      PlantInstanceMother.create({
        userId,
        boughtSeedling: BoughtSeedling.fromPrimitives({
          plantedAt: '2026-04-10'
        })
      })
    );
    await crops().insertOne({ ...bought, seedLotId: toMongoId(seedLotId) });

    await expect(reader.findSownFromLot(seedLotId, userId)).resolves.toEqual(
      []
    );
  });

  it('returns a crop handed over to its giver only, and never the one that arrived', async () => {
    const given = fromLot();
    const receiverId = randomUserId();
    const on = CalendarDate.parse('2026-05-10', 'day');
    const at = new Date('2026-05-10T10:00:00.000Z');
    const arrived = given.arriveIn(
      { on, receiverId, bedId: randomBedId() },
      'giver',
      at
    );
    given.handOver(on, 'giver', at);
    await store(given, arrived);

    await expect(
      reader.findSownFromLot(seedLotId, receiverId)
    ).resolves.toEqual([]);
    const seeds = await reader.findSownFromLot(seedLotId, userId);
    expect(seeds).toHaveLength(1);
    expect(seeds[0]).toMatchObject({
      id: given.id,
      removed: true,
      endReason: 'handed_over'
    });
  });

  it('places a seedling moved twice in the bed it was sown in', async () => {
    const sowingBedId = randomBedId();
    const pottedOnBedId = randomBedId();
    const plantedOutBedId = randomBedId();
    const crop = fromLot({
      bedId: plantedOutBedId,
      germinatedAt: PlantInstanceMother.germinatedOn('2026-03-09'),
      transplants: [
        TransplantRecordMother.between(
          sowingBedId,
          pottedOnBedId,
          '2026-04-01'
        ),
        TransplantRecordMother.between(
          pottedOnBedId,
          plantedOutBedId,
          '2026-04-15'
        )
      ]
    });
    await store(crop);

    const [seed] = await reader.findSownFromLot(seedLotId, userId);

    expect(seed).toEqual({
      id: crop.id,
      sowingBedId,
      sownAt: crop.sownAt.toString(),
      holeId: crop.holeId,
      germinatedAt: '2026-03-09',
      removed: false,
      seeded: false
    });
  });

  it('reads through the seed lot index', async () => {
    await store(
      fromLot(),
      fromLot({ userId: randomUserId(), seedLotId: randomSeedLotId() })
    );

    const stages = await planOfTheOnlyFind('plant_instances', () =>
      reader.findSownFromLot(seedLotId, userId)
    );

    expect(stages).toContainEqual({
      stage: 'IXSCAN',
      indexName: 'plant_instances_user_seed_lot_idx'
    });
    expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
  });
});
