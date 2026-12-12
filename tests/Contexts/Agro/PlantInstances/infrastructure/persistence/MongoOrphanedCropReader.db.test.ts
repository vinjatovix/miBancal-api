import { asClass, asValue } from 'awilix';
import { Collection, type Document, type MongoClient } from 'mongodb';

import { up as createPlantInstancesCollection } from '../../../../../../migrations/scripts/20261005140000-create-plant-instances-collection.js';
import { up as createBedsSoftDeletedIndex } from '../../../../../../migrations/scripts/20261117120000-create-beds-soft-deleted-index.js';
import { up as moveToSowingDays } from '../../../../../../migrations/scripts/20261124120000-plant-instances-sown-at.js';
import { up as dropBedFirstIndex } from '../../../../../../migrations/scripts/20261206130000-plant-instances-drop-bed-active-index.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoBedRepository } from '../../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { bedPersistenceMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedPersistenceMapper.js';
import { PlantInstanceLifecycleStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { MongoOrphanedCropReader } from '../../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoOrphanedCropReader.js';
import type { MongoPlantInstanceDocument } from '../../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/types/MongoPlantInstanceDocument.js';
import { plantInstancePersistenceMapper } from '../../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import {
  randomUserId,
  type UserId
} from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';

let context: DbTestContext;
let bedRepository: BedRepository;
let reader: MongoOrphanedCropReader;
let client: MongoClient;

async function saveSoftDeletedBed(
  deletedBy: string,
  deletedAt: Date
): Promise<Bed> {
  const bed = BedFactory.create();
  bed.markAsDeleted(deletedBy, deletedAt);
  await bedRepository.save(bed);
  return bed;
}

async function seedCrops(
  bed: Bed,
  count: number,
  instanceStatus: PlantInstanceLifecycleStatus = PlantInstanceLifecycleStatus.ACTIVE,
  ownerId: UserId = bed.userId
): Promise<void> {
  const crops = Array.from({ length: count }, () => ({
    ...plantInstancePersistenceMapper.toMongoDocument(
      PlantInstanceMother.create({ userId: ownerId, bedId: bed.id })
    ),
    instanceStatus
  }));
  await client
    .db()
    .collection<MongoPlantInstanceDocument>('plant_instances')
    .insertMany(crops);
}

async function pipelineSentBy(
  read: () => Promise<unknown>
): Promise<Document[]> {
  const aggregateSpy = jest.spyOn(Collection.prototype, 'aggregate');

  try {
    await read();
    const [pipeline] = aggregateSpy.mock.calls.at(-1) ?? [];
    if (pipeline === undefined) throw new TypeError('No aggregate was sent');

    return pipeline;
  } finally {
    aggregateSpy.mockRestore();
  }
}

describe('MongoOrphanedCropReader (integration)', () => {
  const CUTOFF = new Date('2026-11-17T12:00:00.000Z');
  const BEFORE_CUTOFF = new Date('2026-11-17T10:00:00.000Z');

  beforeAll(async () => {
    context = await createDbTestContext({
      bedPersistenceMapper: asValue(bedPersistenceMapper),
      bedRepository: asClass(MongoBedRepository).singleton()
    });
    client = context.client;
    bedRepository = context.container.resolve<BedRepository>('bedRepository');
    reader = new MongoOrphanedCropReader({ db: client.db() });
    await createPlantInstancesCollection(client.db());
    await createBedsSoftDeletedIndex(client.db());
    await moveToSowingDays(client.db());
    await dropBedFirstIndex(client.db());
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('returns a soft-deleted bed that still has active crops, with its owner, deleter and deletion instant', async () => {
    const bed = await saveSoftDeletedBed('deleter', BEFORE_CUTOFF);
    await seedCrops(bed, 2);

    const found = await reader.findBedsWithOrphanedCrops(CUTOFF);

    expect(found).toEqual([
      {
        id: bed.id,
        ownerId: bed.userId,
        deletedBy: 'deleter',
        deletedAt: BEFORE_CUTOFF
      }
    ]);
  });

  it('leaves out active beds even when they have active crops', async () => {
    const bed = BedFactory.create();
    await bedRepository.save(bed);
    await seedCrops(bed, 2);

    await expect(reader.findBedsWithOrphanedCrops(CUTOFF)).resolves.toEqual([]);
  });

  it('leaves out soft-deleted beds whose crops are all removed', async () => {
    const bed = await saveSoftDeletedBed('deleter', BEFORE_CUTOFF);
    await seedCrops(bed, 3, PlantInstanceLifecycleStatus.REMOVED);

    await expect(reader.findBedsWithOrphanedCrops(CUTOFF)).resolves.toEqual([]);
  });

  it('leaves out soft-deleted beds whose only active crops belong to another user', async () => {
    const bed = await saveSoftDeletedBed('deleter', BEFORE_CUTOFF);
    await seedCrops(
      bed,
      2,
      PlantInstanceLifecycleStatus.ACTIVE,
      randomUserId()
    );

    await expect(reader.findBedsWithOrphanedCrops(CUTOFF)).resolves.toEqual([]);
  });

  it('leaves out soft-deleted beds that never had crops', async () => {
    await saveSoftDeletedBed('deleter', BEFORE_CUTOFF);

    await expect(reader.findBedsWithOrphanedCrops(CUTOFF)).resolves.toEqual([]);
  });

  it('leaves out beds deleted at or after the cutoff', async () => {
    const justBefore = await saveSoftDeletedBed(
      'deleter',
      new Date(CUTOFF.getTime() - 1)
    );
    const atCutoff = await saveSoftDeletedBed('deleter', CUTOFF);
    await seedCrops(justBefore, 1);
    await seedCrops(atCutoff, 1);

    const found = await reader.findBedsWithOrphanedCrops(CUTOFF);

    expect(found.map((item) => item.id)).toEqual([justBefore.id]);
  });

  it('returns only the orphaned beds among a mix, oldest deletion first', async () => {
    const newer = await saveSoftDeletedBed(
      'newer-deleter',
      new Date('2026-11-17T11:00:00.000Z')
    );
    const older = await saveSoftDeletedBed(
      'older-deleter',
      new Date('2026-11-17T08:00:00.000Z')
    );
    const settled = await saveSoftDeletedBed('settled', BEFORE_CUTOFF);
    await seedCrops(newer, 1);
    await seedCrops(older, 1);
    await seedCrops(settled, 1, PlantInstanceLifecycleStatus.REMOVED);

    const found = await reader.findBedsWithOrphanedCrops(CUTOFF);

    expect(found.map((item) => item.id)).toEqual([older.id, newer.id]);
  });

  it('serves the beds and the crop lookup from indexes, never a collection scan', async () => {
    const bed = await saveSoftDeletedBed('deleter', BEFORE_CUTOFF);
    await seedCrops(bed, 2);
    const active = BedFactory.create();
    await bedRepository.save(active);
    await seedCrops(active, 1);

    const pipeline = await pipelineSentBy(() =>
      reader.findBedsWithOrphanedCrops(CUTOFF)
    );
    const explain = await client
      .db()
      .collection('beds')
      .aggregate(pipeline)
      .explain('executionStats');
    const plan = JSON.stringify(explain);
    const cropLookup = (explain.stages as Document[]).find(
      (stage) => '$lookup' in stage
    );

    expect(plan).not.toContain('COLLSCAN');
    expect(plan).toContain('beds_soft_deleted_deletedAt');
    expect(cropLookup?.collectionScans).toBe(0);
    expect(cropLookup?.indexesUsed).toEqual([
      expect.stringMatching(/^plant_instances_/)
    ]);
  });
});
