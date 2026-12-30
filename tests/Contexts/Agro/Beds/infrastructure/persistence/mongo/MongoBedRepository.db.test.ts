import { asClass } from 'awilix';
import { type ClientSession, Collection, type MongoClient } from 'mongodb';
import { up as createBedLocationIdIndex } from '../../../../../../../migrations/scripts/20261105120000-bed-location-id-index.js';
import { up as createBedsSoftDeletedIndex } from '../../../../../../../migrations/scripts/20261117120000-create-beds-soft-deleted-index.js';
import { randomBedId } from '../../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedPrimitives } from '../../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedPrimitives.js';
import type { BedRepository } from '../../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoBedRepository } from '../../../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import type { MongoBedDocument } from '../../../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/types/MongoBedDocument.js';
import { bedDomainMapper } from '../../../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { randomUserId } from '../../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { UnitOfWork } from '../../../../../../../src/Contexts/shared/application/interfaces/index.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../../src/Contexts/shared/domain/errors/index.js';
import { toMongoId } from '../../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { random } from '../../../../../shared/fixtures/random.js';
import { BedFactory } from '../../../domain/mothers/BedFactory.js';

let context: DbTestContext;
let repository: BedRepository;
let client: MongoClient;
let unitOfWork: UnitOfWork;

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
    unitOfWork = context.container.resolve<UnitOfWork>('unitOfWork');
    await createBedsSoftDeletedIndex(client.db());
    await createBedLocationIdIndex(client.db());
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

    it.each([
      ['a rectangle', BedFactory.create()],
      ['a circle', BedFactory.circle(40)]
    ])('keeps the shape of %s through a round trip', async (_label, bed) => {
      await repository.save(bed);

      const found = await findExisting(bed.id);

      expect(found.shape).toEqual(bed.shape);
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

  describe('findActiveByLocation', () => {
    it("returns only the owner's active beds of that location", async () => {
      const userId = randomUserId();
      const locationId = random.uuid();
      const first = BedFactory.create({ userId, locationId });
      const second = BedFactory.create({ userId, locationId });
      await repository.save(first);
      await repository.save(second);

      const found = await repository.findActiveByLocation(locationId, userId);

      expect(found.map((b) => b.id).sort((a, b) => a.localeCompare(b))).toEqual(
        [first.id, second.id].sort((a, b) => a.localeCompare(b))
      );
    });

    it('excludes deleted beds, beds of another location and beds of another owner', async () => {
      const userId = randomUserId();
      const otherUserId = randomUserId();
      const locationId = random.uuid();
      const otherLocationId = random.uuid();

      const activeMatch = BedFactory.create({ userId, locationId });
      const deletedBed = BedFactory.create({ userId, locationId });
      deletedBed.markAsDeleted('deleter', new Date());
      const otherLocationBed = BedFactory.create({
        userId,
        locationId: otherLocationId
      });
      const otherOwnerBed = BedFactory.create({
        userId: otherUserId,
        locationId
      });

      await repository.save(activeMatch);
      await repository.save(deletedBed);
      await repository.save(otherLocationBed);
      await repository.save(otherOwnerBed);

      const found = await repository.findActiveByLocation(locationId, userId);

      expect(found.map((b) => b.id)).toEqual([activeMatch.id]);
    });

    it('sees a bed written earlier in the same uncommitted transaction inside unitOfWork.run', async () => {
      const userId = randomUserId();
      const locationId = random.uuid();
      const bed = BedFactory.create({ userId, locationId });

      const foundInside = await unitOfWork.run<Bed[]>(async () => {
        await repository.save(bed);
        return repository.findActiveByLocation(locationId, userId);
      });

      expect(foundInside.map((b) => b.id)).toEqual([bed.id]);
    });

    it('uses the compound index without a collection scan', async () => {
      const userId = randomUserId();
      const locationId = random.uuid();
      const bed = BedFactory.create({ userId, locationId });
      await repository.save(bed);

      const stages = await planOfTheOnlyFind('beds', () =>
        repository.findActiveByLocation(locationId, userId)
      );

      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'beds_userId_locationId'
      });
    });
  });

  describe('findOwnedActiveByIds', () => {
    it('returns the active beds of the owner among the ids', async () => {
      const userId = randomUserId();
      const first = BedFactory.create({ userId });
      const second = BedFactory.create({ userId });
      const unrelated = BedFactory.create({ userId });
      for (const bed of [first, second, unrelated]) {
        await repository.save(bed);
      }

      const found = await repository.findOwnedActiveByIds(
        [first.id, second.id],
        userId
      );

      expect(found.map((bed) => bed.id)).toHaveLength(2);
      expect(found.map((bed) => bed.id)).toEqual(
        expect.arrayContaining([first.id, second.id])
      );
    });

    it('leaves out deleted beds and beds of another user', async () => {
      const userId = randomUserId();
      const own = BedFactory.create({ userId });
      const deleted = BedFactory.create({
        userId,
        deleted: true,
        deletedAt: new Date()
      });
      const foreign = BedFactory.create();
      for (const bed of [own, deleted, foreign]) {
        await repository.save(bed);
      }

      const found = await repository.findOwnedActiveByIds(
        [own.id, deleted.id, foreign.id],
        userId
      );

      expect(found.map((bed) => bed.id)).toEqual([own.id]);
    });

    it('returns an empty list when no id matches', async () => {
      await expect(
        repository.findOwnedActiveByIds([randomBedId()], random.uuid())
      ).resolves.toEqual([]);
    });
  });

  describe('findOwnedByIds', () => {
    it("returns the owner's active and deleted beds among the ids", async () => {
      const userId = randomUserId();
      const active = BedFactory.create({ userId });
      const deleted = BedFactory.create({
        userId,
        deleted: true,
        deletedAt: new Date()
      });
      const unrelated = BedFactory.create({ userId });
      for (const bed of [active, deleted, unrelated]) {
        await repository.save(bed);
      }

      const found = await repository.findOwnedByIds(
        [active.id, deleted.id],
        userId
      );

      expect(found.map((bed) => bed.id)).toHaveLength(2);
      expect(found.map((bed) => bed.id)).toEqual(
        expect.arrayContaining([active.id, deleted.id])
      );
    });

    it('skips unknown ids and beds of another user', async () => {
      const userId = randomUserId();
      const own = BedFactory.create({ userId });
      const foreign = BedFactory.create();
      for (const bed of [own, foreign]) {
        await repository.save(bed);
      }

      const found = await repository.findOwnedByIds(
        [own.id, foreign.id, randomBedId()],
        userId
      );

      expect(found.map((bed) => bed.id)).toEqual([own.id]);
    });

    it('returns an empty list for no ids', async () => {
      await expect(
        repository.findOwnedByIds([], random.uuid())
      ).resolves.toEqual([]);
    });

    it('reads the beds through the primary key, never a collection scan', async () => {
      const userId = randomUserId();
      const beds = [
        BedFactory.create({ userId }),
        BedFactory.create({ userId })
      ];
      for (const bed of beds) {
        await repository.save(bed);
      }

      const stages = await planOfTheOnlyFind('beds', () =>
        repository.findOwnedByIds(
          beds.map((bed) => bed.id),
          userId
        )
      );

      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(stages).toContainEqual({ stage: 'IXSCAN', indexName: '_id_' });
    });
  });

  describe('findAllOwnedBy', () => {
    it("returns every bed of the owner, deleted and unplaced ones included, and none of another user's", async () => {
      const userId = randomUserId();
      const active = BedFactory.create({ userId });
      const deleted = BedFactory.create({
        userId,
        deleted: true,
        deletedAt: new Date()
      });
      const unplaced = BedFactory.create({ userId, locationId: null });
      const foreign = BedFactory.create();
      for (const bed of [active, deleted, unplaced, foreign]) {
        await repository.save(bed);
      }

      const found = await repository.findAllOwnedBy(userId);

      expect(
        found.map((bed) => bed.id).sort((a, b) => a.localeCompare(b))
      ).toEqual(
        [active.id, deleted.id, unplaced.id].sort((a, b) => a.localeCompare(b))
      );
      expect(found.find((bed) => bed.id === deleted.id)?.isDeleted).toBe(true);
    });

    it('returns an empty list for a user who owns no bed', async () => {
      await repository.save(BedFactory.create());

      await expect(repository.findAllOwnedBy(randomUserId())).resolves.toEqual(
        []
      );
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

    it('reports a bed changed concurrently with a stable conflict type', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      await expect(
        repository.conditionalIncrementVersion(bed.id, 99)
      ).rejects.toMatchObject({
        errors: { conflictType: 'concurrentModification', bedId: bed.id }
      });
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

  describe('environment and bed type', () => {
    const storedDocument = async (bed: Bed): Promise<MongoBedDocument | null> =>
      client
        .db()
        .collection<MongoBedDocument>('beds')
        .findOne({ _id: toMongoId(bed.id) });

    it('stores a set attribute as its exact text and raises the version by one', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);
      const current = bedDomainMapper.toPrimitives(bed);

      bed.reclassify({ environment: 'greenhouse' }, 'editor');
      await repository.updateWithDiff(
        current,
        bedDomainMapper.toPrimitives(bed)
      );

      const document = await storedDocument(bed);
      expect(document?.environment).toBe('greenhouse');
      expect(document?.version).toBe(current.version + 1);
    });

    it('removes the key from the stored document when an attribute is cleared', async () => {
      const bed = BedFactory.create({
        environment: 'outdoor',
        bedType: 'raised_bed'
      });
      await repository.save(bed);
      const current = bedDomainMapper.toPrimitives(bed);

      bed.reclassify({ environment: null }, 'editor');
      await repository.updateWithDiff(
        current,
        bedDomainMapper.toPrimitives(bed)
      );

      const document = await storedDocument(bed);
      expect(document).not.toHaveProperty('environment');
      expect(document?.bedType).toBe('raised_bed');
      expect(document?.version).toBe(current.version + 1);
    });

    it('writes nothing and keeps the version when the attributes do not change', async () => {
      const bed = BedFactory.create({ environment: 'indoor' });
      await repository.save(bed);
      const current = bedDomainMapper.toPrimitives(bed);

      bed.reclassify({ environment: 'indoor', bedType: null }, 'editor');
      const outcome = await repository.updateWithDiff(
        current,
        bedDomainMapper.toPrimitives(bed)
      );

      const document = await storedDocument(bed);
      expect(outcome).toBe('unchanged');
      expect(document?.environment).toBe('indoor');
      expect(document?.version).toBe(current.version);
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

  describe('saveMany', () => {
    it('saves all beds in a single batch', async () => {
      const bed1 = BedFactory.create();
      const bed2 = BedFactory.create();

      await repository.saveMany([bed1, bed2]);

      const found1 = await findExisting(bed1.id);
      const found2 = await findExisting(bed2.id);

      expect(found1.id).toBe(bed1.id);
      expect(found2.id).toBe(bed2.id);
    });

    it('throws DomainConflictException on duplicate key', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      const duplicate = BedFactory.create({ id: bed.id });
      const promise = repository.saveMany([duplicate]);

      await expect(promise).rejects.toThrow(DomainConflictException);
    });

    it('resolves without writing when given an empty list', async () => {
      await expect(repository.saveMany([])).resolves.toBeUndefined();
    });
  });

  describe('findExistingIds', () => {
    it('returns ids of beds belonging to another user and deleted beds, omitting nonexistent ids', async () => {
      const ownBed = BedFactory.create();
      const foreignBed = BedFactory.create({ userId: randomUserId() });
      const deletedBed = BedFactory.create({
        deleted: true,
        deletedAt: new Date()
      });
      const nonexistentId = randomBedId();

      await repository.save(ownBed);
      await repository.save(foreignBed);
      await repository.save(deletedBed);

      const existingIds = await repository.findExistingIds([
        ownBed.id,
        foreignBed.id,
        deletedBed.id,
        nonexistentId
      ]);

      expect(existingIds.toSorted((a, b) => a.localeCompare(b))).toEqual(
        [ownBed.id, foreignBed.id, deletedBed.id].toSorted((a, b) =>
          a.localeCompare(b)
        )
      );
    });

    it('returns empty array when given empty list', async () => {
      const result = await repository.findExistingIds([]);

      expect(result).toEqual([]);
    });

    it('deduplicates requested ids when querying storage', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      const result = await repository.findExistingIds([bed.id, bed.id]);

      expect(result).toEqual([bed.id]);
    });
  });

  describe('confirmVersion', () => {
    it('does not throw when bed is active and version matches', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      await expect(
        repository.confirmVersion(bed.id, bed.version)
      ).resolves.toBeUndefined();
    });

    it('throws concurrentModification conflict with bedId when version differs', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);

      const promise = repository.confirmVersion(bed.id, bed.version + 1);

      await expect(promise).rejects.toThrow(DomainConflictException);
      await expect(promise).rejects.toMatchObject({
        errors: {
          conflictType: 'concurrentModification',
          bedId: bed.id
        }
      });
    });

    it('throws concurrentModification conflict with bedId when bed is deleted', async () => {
      const bed = BedFactory.create({
        deleted: true,
        deletedAt: new Date()
      });
      await repository.save(bed);

      const promise = repository.confirmVersion(bed.id, bed.version);

      await expect(promise).rejects.toThrow(DomainConflictException);
      await expect(promise).rejects.toMatchObject({
        errors: {
          conflictType: 'concurrentModification',
          bedId: bed.id
        }
      });
    });

    it('throws concurrentModification conflict with bedId when bed does not exist', async () => {
      const missingId = randomBedId();

      const promise = repository.confirmVersion(missingId, 0);

      await expect(promise).rejects.toThrow(DomainConflictException);
      await expect(promise).rejects.toMatchObject({
        errors: {
          conflictType: 'concurrentModification',
          bedId: missingId
        }
      });
    });
  });

  describe('updateCanvasStates', () => {
    const placed = (): Bed => {
      const bed = BedFactory.create();
      bed.place({ x: 10, y: 20 }, 0, 90, 'grower', new Date());
      return bed;
    };

    it('writes the placement and environment and raises the version', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);
      bed.place({ x: 10, y: 20 }, 0, 90, 'grower', new Date());
      bed.enterGreenhouse('grower', new Date());

      await repository.updateCanvasStates([bed]);

      const found = await findExisting(bed.id);
      expect(found.position).toEqual({ x: 10, y: 20 });
      expect(found.netOrientation).toBe(90);
      expect(found.environment).toBe('greenhouse');
      expect(found.version).toBe(1);
    });

    it('removes the placement of an unplaced bed and keeps its environment', async () => {
      const bed = placed();
      bed.enterGreenhouse('grower', new Date());
      await repository.save(bed);
      bed.unplace('grower', new Date());

      await repository.updateCanvasStates([bed]);

      const stored = await client
        .db()
        .collection<MongoBedDocument>('beds')
        .findOne({ _id: toMongoId(bed.id) });
      expect(stored).not.toHaveProperty('position');
      expect(stored).not.toHaveProperty('rotation');
      expect(stored).not.toHaveProperty('netOrientation');
      expect(stored?.environment).toBe('greenhouse');
    });

    it('names the bed that changed since it was read', async () => {
      const current = placed();
      const stale = placed();
      await repository.save(current);
      await repository.save(stale);
      await repository.conditionalIncrementVersion(stale.id, 0);

      await expect(
        repository.updateCanvasStates([current, stale])
      ).rejects.toMatchObject({
        errors: { conflictType: 'concurrentModification', bedId: stale.id }
      });
    });
  });

  describe('raiseSowingsRevision', () => {
    const stored = (id: string) =>
      client
        .db()
        .collection<MongoBedDocument>('beds')
        .findOne({ _id: toMongoId(id) });

    it('adds one to the beds of the owner, deleted ones included, and to no other', async () => {
      const userId = randomUserId();
      const [active, other] = [
        BedFactory.create({ userId, version: 3 }),
        BedFactory.create({ userId })
      ];
      const deleted = BedFactory.create({ userId });
      deleted.markAsDeleted('gardener');
      const foreign = BedFactory.create();
      await repository.saveMany([active, other, deleted, foreign]);

      await repository.raiseSowingsRevision(
        [active.id, deleted.id, foreign.id],
        userId
      );
      await repository.raiseSowingsRevision([active.id], userId);

      expect(await stored(active.id)).toMatchObject({
        sowingsRevision: 2,
        version: 3
      });
      expect((await stored(deleted.id))?.sowingsRevision).toBe(1);
      expect(await stored(other.id)).not.toHaveProperty('sowingsRevision');
      expect(await stored(foreign.id)).not.toHaveProperty('sowingsRevision');
    });

    it('is kept by a later update and stays out of the bed that is read', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);
      await repository.raiseSowingsRevision([bed.id], bed.userId);
      const read = await findExisting(bed.id);
      const current = bedDomainMapper.toPrimitives(read);

      expect(current).toEqual(bedDomainMapper.toPrimitives(bed));

      await repository.updateWithDiff(current, {
        ...current,
        name: 'North bed'
      });

      expect((await stored(bed.id))?.sowingsRevision).toBe(1);
    });

    it('lets only one of two open transactions add to a bed', async () => {
      const bed = BedFactory.create();
      await repository.save(bed);
      const [one, other] = [client.startSession(), client.startSession()];
      const addIn = (session: ClientSession) =>
        client
          .db()
          .collection<MongoBedDocument>('beds')
          .updateOne(
            { _id: toMongoId(bed.id) },
            { $inc: { sowingsRevision: 1 } },
            { session }
          );

      try {
        one.startTransaction();
        other.startTransaction();
        await addIn(one);

        await expect(addIn(other)).rejects.toMatchObject({
          codeName: 'WriteConflict'
        });
        await one.commitTransaction();
      } finally {
        await one.endSession();
        await other.endSession();
      }

      expect((await stored(bed.id))?.sowingsRevision).toBe(1);
    });
  });

  describe('beds of any owner', () => {
    it('finds the one of another owner and not a deleted one', async () => {
      const foreign = BedFactory.create();
      const deleted = BedFactory.randomDeleted();
      await repository.save(foreign);
      await repository.save(deleted);

      await expect(
        repository.findActiveOfAnyOwnerById(foreign.id)
      ).resolves.toMatchObject({ id: foreign.id, userId: foreign.userId });
      await expect(
        repository.findActiveOfAnyOwnerById(deleted.id)
      ).resolves.toBeNull();
      const found = await repository.findActiveOfAnyOwnerByIds([
        foreign.id,
        foreign.id,
        deleted.id
      ]);
      expect(found.map(({ id }) => id)).toEqual([foreign.id]);
      await expect(repository.findActiveOfAnyOwnerByIds([])).resolves.toEqual(
        []
      );
    });

    it('finds deleted ones too when asked for any state', async () => {
      const foreign = BedFactory.create();
      const deleted = BedFactory.randomDeleted();
      await repository.saveMany([foreign, deleted, BedFactory.create()]);

      const found = await repository.findOfAnyOwnerByIds([
        foreign.id,
        foreign.id,
        deleted.id,
        randomBedId()
      ]);

      expect(new Set(found.map(({ id }) => id))).toEqual(
        new Set([foreign.id, deleted.id])
      );
      expect(found).toHaveLength(2);
      await expect(repository.findOfAnyOwnerByIds([])).resolves.toEqual([]);
    });

    it('sees a bed stored by the transaction it runs in', async () => {
      const bed = BedFactory.create();

      const found = await unitOfWork.run(async () => {
        await repository.save(bed);
        return repository.findOfAnyOwnerByIds([bed.id]);
      });

      expect(found.map(({ id }) => id)).toEqual([bed.id]);
    });
  });

  describe('beds of shared locations', () => {
    it('answers the active beds that each owner has in their own locations', async () => {
      const [first, second, kept] = [
        random.uuid(),
        random.uuid(),
        random.uuid()
      ];
      const [owner, otherOwner] = [randomUserId(), randomUserId()];
      const inFirst = BedFactory.create({ userId: owner, locationId: first });
      const inSecond = BedFactory.create({
        userId: otherOwner,
        locationId: second
      });
      await repository.saveMany([
        inFirst,
        inSecond,
        BedFactory.create({ userId: owner, locationId: kept }),
        BedFactory.create({ userId: owner, locationId: second }),
        BedFactory.create({ userId: owner, locationId: null }),
        BedFactory.randomDeleted({ userId: owner, locationId: first })
      ]);

      const refs = await repository.findActiveRefsBySharedLocations([
        { ownerId: owner, locationIds: [first] },
        { ownerId: otherOwner, locationIds: [second] }
      ]);

      expect(new Set(refs)).toEqual(
        new Set([
          { id: inFirst.id, ownerId: owner },
          { id: inSecond.id, ownerId: otherOwner }
        ])
      );
    });

    it('finds nothing in a location paired with another owner', async () => {
      const bed = BedFactory.create({ locationId: random.uuid() });
      await repository.save(bed);

      await expect(
        repository.findActiveRefsBySharedLocations([
          { ownerId: randomUserId(), locationIds: [bed.locationId ?? ''] }
        ])
      ).resolves.toEqual([]);
    });

    it('asks nothing when no location is shared', async () => {
      const find = jest.spyOn(Collection.prototype, 'find');

      try {
        await expect(
          repository.findActiveRefsBySharedLocations([])
        ).resolves.toEqual([]);
        expect(find).not.toHaveBeenCalled();
      } finally {
        find.mockRestore();
      }
    });

    it('reads the beds of several owners without scanning the collection', async () => {
      const stages = await planOfTheOnlyFind('beds', () =>
        repository.findActiveRefsBySharedLocations(
          Array.from({ length: 3 }, () => ({
            ownerId: randomUserId(),
            locationIds: [random.uuid(), random.uuid()]
          }))
        )
      );

      expect(stages.map(({ stage }) => stage)).toContain('IXSCAN');
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    });
  });
});
