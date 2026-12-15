import { asClass } from 'awilix';
import type { Db } from 'mongodb';

import { up } from '../../../../../../../migrations/scripts/20261005140000-create-plant-instances-collection.js';
import { up as createOutboxCollection } from '../../../../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { DeleteBed } from '../../../../../../../src/Contexts/Agro/Beds/application/useCases/index.js';
import type { Bed } from '../../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoBedRepository } from '../../../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { PlantInstanceLifecycleStatus } from '../../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { MongoPlantInstanceDocument } from '../../../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/types/MongoPlantInstanceDocument.js';
import type { PlantInstancePersistenceMapper } from '../../../../../../../src/Contexts/Agro/PlantInstances/mappers/interfaces/PlantInstancePersistenceMapper.js';
import type { UserSessionInfo } from '../../../../../../../src/Contexts/Auth/application/index.js';
import type { OutboxRepository } from '../../../../../../../src/Contexts/shared/application/outbox/OutboxRepository.js';
import { toMongoId } from '../../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { measureMs, median } from '../../../../../../shared/utils/latency.js';
import { random } from '../../../../../shared/fixtures/random.js';
import { PlantInstanceMother } from '../../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { BedFactory } from '../../../domain/mothers/BedFactory.js';

const WRITE_BUDGET_MS = 150;
const LATENCY_RUNS = 10;

let context: DbTestContext;
let db: Db;
let bedRepository: BedRepository;
let outboxRepository: OutboxRepository;
let persistenceMapper: PlantInstancePersistenceMapper;

type StagedBedDeletion = {
  eventName: string;
  aggregateId: string;
  occurredAt: Date;
  payload: { ownerId: string; deletedBy: string };
};

class ForcedFailure extends Error {}

function ownerOf(bed: Bed): UserSessionInfo {
  return {
    id: bed.userId,
    username: 'gardener',
    email: random.email(),
    roles: ['user']
  };
}

function deleteBed(): DeleteBed {
  return context.container.createScope().resolve<DeleteBed>('deleteBed');
}

async function seedBed(): Promise<Bed> {
  const bed = BedFactory.create();
  await bedRepository.save(bed);

  return bed;
}

async function seedBedWithCrops(cropCount: number): Promise<Bed> {
  const bed = await seedBed();

  const crops = Array.from({ length: cropCount }, () =>
    persistenceMapper.toMongoDocument(
      PlantInstanceMother.create({ userId: bed.userId, bedId: bed.id })
    )
  );
  await db
    .collection<MongoPlantInstanceDocument>('plant_instances')
    .insertMany(crops);

  return bed;
}

async function cropsInBed(bed: Bed): Promise<MongoPlantInstanceDocument[]> {
  return db
    .collection<MongoPlantInstanceDocument>('plant_instances')
    .find({ bedId: toMongoId(bed.id) })
    .toArray();
}

async function stagedEvents(): Promise<StagedBedDeletion[]> {
  return db.collection<StagedBedDeletion>('outbox').find().toArray();
}

describe('DeleteBed transaction (integration)', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      bedRepository: asClass(MongoBedRepository).singleton(),
      deleteBed: asClass(DeleteBed).scoped()
    });
    db = context.db;
    await up(db);
    await createOutboxCollection(db);

    const { container } = context;
    bedRepository = container.resolve<BedRepository>('bedRepository');
    outboxRepository = container.resolve<OutboxRepository>('outboxRepository');
    persistenceMapper = container.resolve<PlantInstancePersistenceMapper>(
      'plantInstancePersistenceMapper'
    );
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  it('soft-deletes the bed and stages its deletion while leaving the crops to the asynchronous cascade', async () => {
    const bed = await seedBedWithCrops(3);

    await deleteBed().execute(bed.id, ownerOf(bed), [bed.version]);

    const stored = await bedRepository.findById(bed.id);
    expect(stored?.isDeleted).toBe(true);
    const crops = await cropsInBed(bed);
    expect(crops).toHaveLength(3);
    expect(
      crops.every(
        (crop) => crop.instanceStatus === PlantInstanceLifecycleStatus.ACTIVE
      )
    ).toBe(true);
    expect(await stagedEvents()).toHaveLength(1);
  });

  it('stages the owner, the deleter and the deletion instant the crop cascade needs', async () => {
    const bed = await seedBedWithCrops(1);

    await deleteBed().execute(bed.id, ownerOf(bed), [bed.version]);

    const stored = await bedRepository.findById(bed.id);
    const [staged] = await stagedEvents();
    expect(staged).toMatchObject({
      eventName: 'bed.deleted',
      aggregateId: bed.id,
      payload: { ownerId: bed.userId, deletedBy: 'gardener' }
    });
    expect(staged?.occurredAt.toISOString()).toBe(
      stored?.deletedAt?.toISOString()
    );
  });

  it('keeps the bed active and stages nothing when staging the deletion fails', async () => {
    const bed = await seedBedWithCrops(3);
    jest
      .spyOn(outboxRepository, 'stage')
      .mockRejectedValue(new ForcedFailure());

    await expect(
      deleteBed().execute(bed.id, ownerOf(bed), [bed.version])
    ).rejects.toBeInstanceOf(ForcedFailure);

    const stored = await bedRepository.findById(bed.id);
    expect(stored?.isDeleted).toBe(false);
    expect(stored?.version).toBe(bed.version);
    expect(await stagedEvents()).toEqual([]);
  });

  // The deletion no longer touches crops (see the first test), so seeding them
  // here would not change what is measured: the bed write plus the staging.
  it('soft-deletes a bed and stages its deletion within the write budget (median)', async () => {
    const samples: number[] = [];

    for (let run = 0; run < LATENCY_RUNS; run += 1) {
      const bed = await seedBed();
      const useCase = deleteBed();

      samples.push(
        await measureMs(() =>
          useCase.execute(bed.id, ownerOf(bed), [bed.version])
        )
      );
    }

    expect(median(samples)).toBeLessThan(WRITE_BUDGET_MS);
  });
});
