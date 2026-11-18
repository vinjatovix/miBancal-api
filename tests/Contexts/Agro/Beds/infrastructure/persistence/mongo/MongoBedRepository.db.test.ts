import { asClass } from 'awilix';
import { Collection, type Document, type MongoClient } from 'mongodb';
import { up as createPlantInstancesCollection } from '../../../../../../../migrations/scripts/20261005140000-create-plant-instances-collection.js';
import { up as createBedsSoftDeletedIndex } from '../../../../../../../migrations/scripts/20261117120000-create-beds-soft-deleted-index.js';
import { randomBedId } from '../../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedPrimitives } from '../../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedPrimitives.js';
import type { BedRepository } from '../../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoBedRepository } from '../../../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { bedDomainMapper } from '../../../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { PlantInstanceLifecycleStatus } from '../../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { MongoPlantInstanceDocument } from '../../../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/types/MongoPlantInstanceDocument.js';
import { plantInstancePersistenceMapper } from '../../../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import {
  randomUserId,
  type UserId
} from '../../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../../../../shared/fixtures/random.js';
import { PlantInstanceMother } from '../../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { BedFactory } from '../../../domain/mothers/BedFactory.js';

let context: DbTestContext;
let repository: BedRepository;
let client: MongoClient;

async function saveSoftDeletedBed(
  deletedBy: string,
  deletedAt: Date
): Promise<Bed> {
  const bed = BedFactory.create();
  bed.markAsDeleted(deletedBy, deletedAt);
  await repository.save(bed);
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

async function findExisting(id: string): Promise<Bed> {
  const found = await repository.findById(id);

  if (found === null) {
    throw new Error('Expected the bed to exist');
  }

  return found;
}

describe('MongoBedRepository', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      bedRepository: asClass(MongoBedRepository).singleton()
    });
    client = context.client;
    repository = context.container.resolve<BedRepository>('bedRepository');
    await createPlantInstancesCollection(client.db());
    await createBedsSoftDeletedIndex(client.db());
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  describe('save + findById', () => {
    it('should save and retrieve a bed', async () => {
      const bed = BedFactory.create();

      await repository.save(bed);

      const found = await findExisting(bed.id);

      expect(found.id).toBe(bed.id);
      expect(found.width.value).toBe(bed.width.value);
      expect(found.height.value).toBe(bed.height.value);
      expect(found.name.value).toBe(bed.name.value);
    });

    it('should save and retrieve a bed with locationId', async () => {
      const locationId = random.uuid();
      const bed = BedFactory.create({ locationId });

      await repository.save(bed);

      const found = await findExisting(bed.id);

      expect(found.locationId).toBe(locationId);
    });

    it('should return the bed reconstructed as the saved one', async () => {
      const bed = BedFactory.random();

      await repository.save(bed);

      const found = await findExisting(bed.id);

      expect(bedDomainMapper.toPrimitives(found)).toMatchObject(
        bedDomainMapper.toPrimitives(bed)
      );
    });

    it('should return null if bed does not exist', async () => {
      await expect(repository.findById(randomBedId())).resolves.toBeNull();
    });

    it('should propagate infrastructure failures instead of returning null', async () => {
      const error = new Error('connection lost');
      const findOne = jest
        .spyOn(Collection.prototype, 'findOne')
        .mockRejectedValueOnce(error);

      try {
        await expect(repository.findById(randomBedId())).rejects.toBe(error);
      } finally {
        findOne.mockRestore();
      }
    });

    it('should return the correct bed among multiple entries', async () => {
      const bed1 = BedFactory.create();

      const bed2 = BedFactory.create();

      await repository.save(bed1);
      await repository.save(bed2);

      const found1 = await findExisting(bed1.id);
      const found2 = await findExisting(bed2.id);

      expect(found1.id).toBe(bed1.id);
      expect(found2.id).toBe(bed2.id);
    });
  });

  describe('findOwnedActiveById', () => {
    it('should return the bed when it is active and owned by the user', async () => {
      const bed = BedFactory.create();

      await repository.save(bed);

      const found = await repository.findOwnedActiveById(bed.id, bed.userId);

      expect(found?.id).toBe(bed.id);
    });

    it('should return null when the bed belongs to another user', async () => {
      const bed = BedFactory.create();

      await repository.save(bed);

      await expect(
        repository.findOwnedActiveById(bed.id, random.uuid())
      ).resolves.toBeNull();
    });

    it('should return null when the bed is soft-deleted', async () => {
      const bed = BedFactory.create({ deleted: true, deletedAt: new Date() });

      await repository.save(bed);

      await expect(
        repository.findOwnedActiveById(bed.id, bed.userId)
      ).resolves.toBeNull();
    });

    it('should return null when the bed does not exist', async () => {
      await expect(
        repository.findOwnedActiveById(randomBedId(), random.uuid())
      ).resolves.toBeNull();
    });
  });

  describe('exists', () => {
    it('should return true if bed exists', async () => {
      const bed = BedFactory.create();

      await repository.save(bed);

      const exists = await repository.exists(bed.id);

      expect(exists).toBe(true);
    });

    it("should return false if bed doesn't exist", async () => {
      const exists = await repository.exists('non-existing-id');

      expect(exists).toBe(false);
    });
  });

  describe('updateWithDiff', () => {
    it('should update bed dimensions', async () => {
      const bed = BedFactory.random();
      const current = bedDomainMapper.toPrimitives(bed);

      await repository.save(bed);

      const updated = {
        ...current,
        width: bed.width.value + 100,
        height: bed.height.value + 100
      };

      await repository.updateWithDiff(current, updated);

      const found = await findExisting(bed.id);

      expect(found.width.value).toBe(updated.width);
      expect(found.height.value).toBe(updated.height);
    });

    it('should persist deletedAt as an ISO string when soft-deleting', async () => {
      const bed = BedFactory.create();
      const current = bedDomainMapper.toPrimitives(bed);

      await repository.save(bed);

      bed.markAsDeleted('test-user');
      const deleted = bedDomainMapper.toPrimitives(bed);

      await repository.updateWithDiff(current, deleted);

      const document = await client
        .db()
        .collection('beds')
        .findOne({ deleted: true });

      expect(typeof document?.deletedAt).toBe('string');
      expect(document?.deletedAt).toBe(bed.deletedAt?.toISOString());
    });

    it('should throw DomainNotFoundException when updating a soft-deleted bed', async () => {
      const bed = BedFactory.create({ deleted: true });
      const current = bedDomainMapper.toPrimitives(bed);

      await repository.save(bed);

      const updated = {
        ...current,
        name: 'Updated Name'
      } satisfies BedPrimitives;

      await expect(repository.updateWithDiff(current, updated)).rejects.toThrow(
        DomainNotFoundException
      );

      await expect(repository.updateWithDiff(current, updated)).rejects.toThrow(
        `Bed not found: ${bed.id}`
      );

      const storedBed = await repository.findById(bed.id);
      expect(storedBed?.name.value).toBe(bed.name.value);
    });

    it('should throw DomainNotFoundException when updating a non-existent bed', async () => {
      const bed = BedFactory.create();
      const current = bedDomainMapper.toPrimitives(bed);
      const updated = { ...current, name: 'Updated Name' };

      let thrownError: Error | undefined;
      try {
        await repository.updateWithDiff(current, updated);
      } catch (e) {
        thrownError = e as Error;
      }

      expect(thrownError).toBeInstanceOf(DomainNotFoundException);
      expect(thrownError?.message).toMatch(/Bed not found/);
      expect(thrownError?.message).toContain(current.id);

      const exists = await repository.exists(current.id);
      expect(exists).toBe(false);
    });

    it('should increment the version on every successful update', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      const current = bedDomainMapper.toPrimitives(bed);
      await repository.updateWithDiff(current, {
        ...current,
        name: 'Updated Name'
      });

      const storedBed = await repository.findById(bed.id);
      expect(storedBed?.version).toBe(current.version + 1);
    });

    it('should update a bed stored without a version field', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);
      await client
        .db()
        .collection('beds')
        .updateMany({}, { $unset: { version: '' } });

      const current = bedDomainMapper.toPrimitives(await findExisting(bed.id));
      await repository.updateWithDiff(current, {
        ...current,
        name: 'Updated Name'
      });

      const storedBed = await findExisting(bed.id);
      expect(current.version).toBe(0);
      expect(storedBed.name.value).toBe('Updated Name');
      expect(storedBed.version).toBe(1);
    });

    it('should throw DomainStaleVersionException when updating from a stale version', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      const stale = bedDomainMapper.toPrimitives(bed);
      await repository.updateWithDiff(stale, {
        ...stale,
        name: 'First writer'
      });

      await expect(
        repository.updateWithDiff(stale, { ...stale, name: 'Second writer' })
      ).rejects.toThrow(DomainStaleVersionException);

      const storedBed = await repository.findById(bed.id);
      expect(storedBed?.name.value).toBe('First writer');
    });

    it('should not soft-delete a bed that was modified concurrently', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      const readByDelete = bedDomainMapper.toPrimitives(bed);
      await repository.updateWithDiff(readByDelete, {
        ...readByDelete,
        name: 'Concurrent rename'
      });

      bed.markAsDeleted('test-user');
      const deleted = bedDomainMapper.toPrimitives(bed);

      await expect(
        repository.updateWithDiff(readByDelete, deleted)
      ).rejects.toThrow(DomainStaleVersionException);

      const storedBed = await repository.findById(bed.id);
      expect(storedBed?.isDeleted).toBe(false);
      expect(storedBed?.name.value).toBe('Concurrent rename');
    });

    it('conditionally increments the bed version', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      await repository.conditionalIncrementVersion(bed.id, 0);

      const found = await findExisting(bed.id);
      expect(found.version).toBe(1);
    });

    it('throws DomainConflictException when conditionalIncrementVersion version does not match', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      await expect(
        repository.conditionalIncrementVersion(bed.id, 99)
      ).rejects.toThrow(DomainConflictException);
    });

    it('should not report a stale version as a business conflict', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      const stale = bedDomainMapper.toPrimitives(bed);
      await repository.updateWithDiff(stale, {
        ...stale,
        name: 'First writer'
      });

      await expect(
        repository.updateWithDiff(stale, { ...stale, name: 'Second writer' })
      ).rejects.not.toBeInstanceOf(DomainConflictException);
    });

    it('should throw DomainNotFoundException instead of a stale version for a soft-deleted bed', async () => {
      const bed = BedFactory.create();
      bed.markAsDeleted('test-user');
      await repository.save(bed);

      const current = bedDomainMapper.toPrimitives(bed);

      await expect(
        repository.updateWithDiff(
          { ...current, version: current.version + 5 },
          { ...current, version: current.version + 5, name: 'Other name' }
        )
      ).rejects.toThrow(DomainNotFoundException);
    });

    it('stores the audit metadata it receives, adds none of its own and reports it wrote', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      const current = bedDomainMapper.toPrimitives(bed);
      const updated = { ...current, name: 'Updated Name' };

      const outcome = await repository.updateWithDiff(current, updated);

      const storedBed = await findExisting(bed.id);
      expect(bedDomainMapper.toPrimitives(storedBed)).toEqual({
        ...updated,
        version: current.version + 1
      });
      expect(outcome).toBe('written');
    });

    describe('empty diff', () => {
      it('reports unchanged and writes nothing when the bed is active at the expected version', async () => {
        const bed = BedFactory.create();
        await repository.save(bed);

        const current = bedDomainMapper.toPrimitives(bed);
        const outcome = await repository.updateWithDiff(current, {
          ...current
        });

        const storedBed = await findExisting(bed.id);
        expect(outcome).toBe('unchanged');
        expect(bedDomainMapper.toPrimitives(storedBed)).toEqual(current);
      });

      it('throws DomainStaleVersionException when the stored version moved', async () => {
        const bed = BedFactory.create();
        await repository.save(bed);

        const stale = bedDomainMapper.toPrimitives(bed);
        await repository.updateWithDiff(stale, { ...stale, name: 'Moved' });

        await expect(
          repository.updateWithDiff(stale, { ...stale })
        ).rejects.toThrow(DomainStaleVersionException);
      });

      it('throws DomainNotFoundException when the bed was soft-deleted', async () => {
        const bed = BedFactory.create();
        const current = bedDomainMapper.toPrimitives(bed);
        bed.markAsDeleted('test-user');
        await repository.save(bed);

        await expect(
          repository.updateWithDiff(current, { ...current })
        ).rejects.toThrow(DomainNotFoundException);
      });

      it('throws DomainNotFoundException when the bed does not exist', async () => {
        const current = bedDomainMapper.toPrimitives(BedFactory.create());

        await expect(
          repository.updateWithDiff(current, { ...current })
        ).rejects.toThrow(DomainNotFoundException);
      });
    });

    it('should not count documents after a successful conditional write', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);
      const countSpy = jest.spyOn(Collection.prototype, 'countDocuments');

      try {
        const current = bedDomainMapper.toPrimitives(bed);
        await repository.updateWithDiff(current, {
          ...current,
          name: 'Updated Name'
        });

        expect(countSpy).not.toHaveBeenCalled();
      } finally {
        countSpy.mockRestore();
      }
    });

    it('should count documents exactly once after a failed conditional write', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      const stale = bedDomainMapper.toPrimitives(bed);
      await repository.updateWithDiff(stale, {
        ...stale,
        name: 'First writer'
      });
      const countSpy = jest.spyOn(Collection.prototype, 'countDocuments');

      try {
        await expect(
          repository.updateWithDiff(stale, { ...stale, name: 'Second writer' })
        ).rejects.toThrow(DomainStaleVersionException);

        expect(countSpy).toHaveBeenCalledTimes(1);
      } finally {
        countSpy.mockRestore();
      }
    });

    it('should persist relocated locationId as BSON Binary so it is retrievable via findByUserId filter', async () => {
      const userId = randomUserId();
      const initialLocationId = random.uuid();
      const newLocationId = random.uuid();
      const bed = BedFactory.create({ userId, locationId: initialLocationId });
      await repository.save(bed);

      const current = bedDomainMapper.toPrimitives(bed);
      const updated = { ...current, locationId: newLocationId };
      await repository.updateWithDiff(current, updated);

      const found = await repository.findByUserId(userId, {
        locationId: newLocationId
      });

      expect(found).toHaveLength(1);
      expect(found[0]?.id).toBe(bed.id);
      expect(found[0]?.locationId).toBe(newLocationId);
    });
  });

  describe('findByUserId', () => {
    it('should find beds by user id', async () => {
      const bed1 = BedFactory.create();
      const bed2 = BedFactory.create();

      await repository.save(bed1);
      await repository.save(bed2);

      const found = await repository.findByUserId(bed1.userId);

      expect(found).toHaveLength(1);
      expect(found[0]?.id).toBe(bed1.id);
    });

    it('should return empty array if user has no beds', async () => {
      const found = await repository.findByUserId(random.uuid());

      expect(found).toEqual([]);
    });

    it('should filter beds by locationId string', async () => {
      const userId = randomUserId();
      const locA = random.uuid();
      const locB = random.uuid();
      const bedA1 = BedFactory.create({ userId, locationId: locA });
      const bedA2 = BedFactory.create({ userId, locationId: locA });
      const bedB = BedFactory.create({ userId, locationId: locB });

      await repository.save(bedA1);
      await repository.save(bedA2);
      await repository.save(bedB);

      const found = await repository.findByUserId(userId, { locationId: locA });

      expect(found.map((b) => b.id).sort((a, b) => a.localeCompare(b))).toEqual(
        [bedA1.id, bedA2.id].sort((a, b) => a.localeCompare(b))
      );
    });

    it('should filter beds by locationId exact object { eq }', async () => {
      const userId = randomUserId();
      const locA = random.uuid();
      const bed = BedFactory.create({ userId, locationId: locA });

      await repository.save(bed);

      const found = await repository.findByUserId(userId, {
        locationId: { eq: locA }
      });

      expect(found).toHaveLength(1);
      expect(found[0]?.id).toBe(bed.id);
    });

    it('should return empty array for non-matching locationId', async () => {
      const userId = randomUserId();
      const bed = BedFactory.create({ userId, locationId: random.uuid() });

      await repository.save(bed);

      const found = await repository.findByUserId(userId, {
        locationId: random.uuid()
      });

      expect(found).toEqual([]);
    });
  });

  describe('findSoftDeletedWithActiveCrops', () => {
    const CUTOFF = new Date('2026-11-17T12:00:00.000Z');
    const BEFORE_CUTOFF = new Date('2026-11-17T10:00:00.000Z');

    it('returns a soft-deleted bed that still has active crops, with its owner, deleter and deletion instant', async () => {
      const bed = await saveSoftDeletedBed('deleter', BEFORE_CUTOFF);
      await seedCrops(bed, 2);

      const found = await repository.findSoftDeletedWithActiveCrops(CUTOFF);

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
      await repository.save(bed);
      await seedCrops(bed, 2);

      await expect(
        repository.findSoftDeletedWithActiveCrops(CUTOFF)
      ).resolves.toEqual([]);
    });

    it('leaves out soft-deleted beds whose crops are all removed', async () => {
      const bed = await saveSoftDeletedBed('deleter', BEFORE_CUTOFF);
      await seedCrops(bed, 3, PlantInstanceLifecycleStatus.REMOVED);

      await expect(
        repository.findSoftDeletedWithActiveCrops(CUTOFF)
      ).resolves.toEqual([]);
    });

    // The sweep retires crops by bed and owner, so reporting a bed whose active
    // crops belong to someone else would warn on every sweep and retire none.
    it('leaves out soft-deleted beds whose only active crops belong to another user', async () => {
      const bed = await saveSoftDeletedBed('deleter', BEFORE_CUTOFF);
      await seedCrops(
        bed,
        2,
        PlantInstanceLifecycleStatus.ACTIVE,
        randomUserId()
      );

      await expect(
        repository.findSoftDeletedWithActiveCrops(CUTOFF)
      ).resolves.toEqual([]);
    });

    it('leaves out soft-deleted beds that never had crops', async () => {
      await saveSoftDeletedBed('deleter', BEFORE_CUTOFF);

      await expect(
        repository.findSoftDeletedWithActiveCrops(CUTOFF)
      ).resolves.toEqual([]);
    });

    it('leaves out beds deleted at or after the cutoff', async () => {
      const justBefore = await saveSoftDeletedBed(
        'deleter',
        new Date(CUTOFF.getTime() - 1)
      );
      const atCutoff = await saveSoftDeletedBed('deleter', CUTOFF);
      await seedCrops(justBefore, 1);
      await seedCrops(atCutoff, 1);

      const found = await repository.findSoftDeletedWithActiveCrops(CUTOFF);

      expect(found.map(({ id }) => id)).toEqual([justBefore.id]);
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

      const found = await repository.findSoftDeletedWithActiveCrops(CUTOFF);

      expect(found.map(({ id }) => id)).toEqual([older.id, newer.id]);
    });

    it('serves the beds and the crop lookup from indexes, never a collection scan', async () => {
      const bed = await saveSoftDeletedBed('deleter', BEFORE_CUTOFF);
      await seedCrops(bed, 2);
      const active = BedFactory.create();
      await repository.save(active);
      await seedCrops(active, 1);

      const pipeline = await pipelineSentBy(() =>
        repository.findSoftDeletedWithActiveCrops(CUTOFF)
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
});
