import { asClass } from 'awilix';
import type { Db } from 'mongodb';

import { up as createCultivationLogEntries } from '../../../../../../migrations/scripts/20261218120000-create-cultivation-log-entries-collection.js';
import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { createCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import type { MongoCultivationLogEntryDocument } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/types/MongoCultivationLogEntryDocument.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { CultivationLogEntryMother } from '../../domain/mothers/CultivationLogEntryMother.js';

const EARLIEST_ID = createCultivationLogEntryId(
  '00000000-0000-7000-8000-000000000001'
);
const MIDDLE_ID = createCultivationLogEntryId(
  '00000000-0000-7000-8000-000000000002'
);
const LATEST_ID = createCultivationLogEntryId(
  '00000000-0000-7000-8000-000000000003'
);

const holdsNoEmptyValue = (value: unknown): boolean => {
  if (value === null || value === '') return false;
  if (typeof value !== 'object' || value instanceof Date) return true;

  const nested = Object.values(value);
  return nested.length > 0 && nested.every(holdsNoEmptyValue);
};

describe('MongoCultivationLogEntryRepository', () => {
  let context: DbTestContext;
  let db: Db;
  let repository: CultivationLogEntryRepository;

  const storedDocument = (id: string) =>
    db
      .collection<MongoCultivationLogEntryDocument>('cultivation_log_entries')
      .findOne({ _id: toMongoId(id) });

  const createAll = async (
    entries: readonly CultivationLogEntry[]
  ): Promise<void> => {
    for (const entry of entries) {
      await repository.create(entry);
    }
  };

  beforeAll(async () => {
    context = await createDbTestContext({
      cultivationLogEntryRepository: asClass(
        MongoCultivationLogEntryRepository
      ).singleton()
    });
    db = context.db;
    await createCultivationLogEntries(db);
    repository = context.container.resolve('cultivationLogEntryRepository');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  describe('create', () => {
    it.each(CultivationLogEntryMother.KINDS)(
      'stores a $type with scope $scope and reads back every field',
      async (kind) => {
        const userId = randomUserId();
        const full = CultivationLogEntryMother.of(kind, { userId });
        const minimum = CultivationLogEntryMother.of(
          kind,
          { userId, date: '2026-12-11' },
          'minimum'
        );

        await createAll([full, minimum]);

        const stored = await repository.findAllOwnedBy(userId);
        expect(stored.map((entry) => entry.toPrimitives())).toEqual([
          full.toPrimitives(),
          minimum.toPrimitives()
        ]);
        expect(holdsNoEmptyValue(await storedDocument(full.id))).toBe(true);
        expect(holdsNoEmptyValue(await storedDocument(minimum.id))).toBe(true);
      }
    );

    it.each([
      ['the same user', (entry: CultivationLogEntry) => entry.userId],
      ['another user', () => randomUserId()]
    ])(
      'refuses an id already used by %s and keeps the first entry',
      async (_label, ownerAfter) => {
        const first = CultivationLogEntryMother.forBed();
        await repository.create(first);
        const before = await storedDocument(first.id);

        const again = repository.create(
          CultivationLogEntryMother.forBed({
            id: first.id,
            userId: ownerAfter(first),
            details: { amountLiters: 99 }
          })
        );

        await expect(again).rejects.toBeInstanceOf(DomainConflictException);
        expect(await storedDocument(first.id)).toEqual(before);
      }
    );
  });

  describe('findAllOwnedBy', () => {
    it('gives the entries by day and then in the order they were recorded', async () => {
      const userId = randomUserId();
      const nextDay = CultivationLogEntryMother.forBed({
        id: EARLIEST_ID,
        userId,
        date: '2026-12-11',
        recordedAt: new Date('2026-12-11T07:00:00.000Z')
      });
      const recordedFirst = CultivationLogEntryMother.forBed({
        id: LATEST_ID,
        userId,
        date: '2026-12-10',
        recordedAt: new Date('2026-12-11T08:00:00.000Z')
      });
      const recordedSecond = CultivationLogEntryMother.forBed({
        id: MIDDLE_ID,
        userId,
        date: '2026-12-10',
        recordedAt: new Date('2026-12-11T09:00:00.000Z')
      });
      await createAll([nextDay, recordedSecond, recordedFirst]);

      const entries = await repository.findAllOwnedBy(userId);

      expect(entries.map(({ id }) => id)).toEqual([
        recordedFirst.id,
        recordedSecond.id,
        nextDay.id
      ]);
    });

    it('leaves out the entries of another user', async () => {
      const own = CultivationLogEntryMother.forBed();
      await createAll([own, CultivationLogEntryMother.forBed()]);

      const entries = await repository.findAllOwnedBy(own.userId);

      expect(entries.map(({ id }) => id)).toEqual([own.id]);
    });
  });

  describe('deleteOwned', () => {
    it('deletes the entry of its owner and no other', async () => {
      const entry = CultivationLogEntryMother.forBed();
      const kept = CultivationLogEntryMother.forBed({ userId: entry.userId });
      await createAll([entry, kept]);

      expect(await repository.deleteOwned(entry.id, entry.userId)).toBe(true);

      expect(await storedDocument(entry.id)).toBeNull();
      expect(await storedDocument(kept.id)).not.toBeNull();
    });

    it('keeps the entry of another user', async () => {
      const entry = CultivationLogEntryMother.forBed();
      await repository.create(entry);

      expect(await repository.deleteOwned(entry.id, randomUserId())).toBe(
        false
      );
      expect(await storedDocument(entry.id)).not.toBeNull();
    });

    it('finds nothing to delete for a missing entry', async () => {
      expect(await repository.deleteOwned(LATEST_ID, randomUserId())).toBe(
        false
      );
    });
  });

  it('never changes an entry when others of the same bed, type and day come and go', async () => {
    const sameWork = { userId: randomUserId(), bedId: randomBedId() };
    const entry = CultivationLogEntryMother.forBed(sameWork);
    await repository.create(entry);
    const before = await storedDocument(entry.id);

    const twin = CultivationLogEntryMother.forBed(sameWork);
    await createAll([twin, CultivationLogEntryMother.forBed(sameWork)]);
    await repository.deleteOwned(twin.id, twin.userId);

    expect(await storedDocument(entry.id)).toEqual(before);
  });

  it('reads the log of a gardener in order from the index alone', async () => {
    const userId = randomUserId();
    await createAll([
      CultivationLogEntryMother.forBed({ userId, date: '2026-11-02' }),
      CultivationLogEntryMother.forCrop({ userId, date: '2026-11-01' }),
      CultivationLogEntryMother.forBed()
    ]);

    const plan = await planOfTheOnlyFind('cultivation_log_entries', () =>
      repository.findAllOwnedBy(userId)
    );
    const executionStages = plan.map(({ stage }) => stage);

    expect(plan).toContainEqual({
      stage: 'IXSCAN',
      indexName: 'cultivation_log_entries_userId_date'
    });
    expect(executionStages).not.toContain('COLLSCAN');
    expect(executionStages).not.toContain('SORT');
  });
});
