import { asClass } from 'awilix';
import type { Db } from 'mongodb';

import { up as createRemindersCollection } from '../../../../../../migrations/scripts/20261202120000-create-reminders-collection.js';
import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderFilter } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderFilter.js';
import type { ReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import { DismissalReason } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/DismissalReason.js';
import { MongoReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import type { MongoReminderDocument } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/types/MongoReminderDocument.js';
import { reminderPersistenceMapper } from '../../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import type { QueryOptions } from '../../../../../../src/shared/domain/query/interfaces/QueryOptions.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { planOfTheOnlyFind } from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

let context: DbTestContext;
let repository: ReminderRepository;
let db: Db;

const ACTOR = 'gardener';
const AT = new Date('2026-12-06T09:30:00.000Z');

const reminders = () => db.collection<MongoReminderDocument>('reminders');

const storedDocument = (id: string) =>
  reminders().findOne({ _id: toMongoId(id) });

const createAll = async (reminders: Reminder[]): Promise<void> => {
  for (const reminder of reminders) {
    await repository.create(reminder);
  }
};

const ownerOptions = (
  userId: string,
  options: Omit<QueryOptions<ReminderFilter>, 'filter'> & {
    filter?: Omit<ReminderFilter, 'userId'>;
  } = {}
): QueryOptions<ReminderFilter> => ({
  ...options,
  filter: { ...options.filter, userId: { eq: userId } }
});

const listedIds = async (
  options: QueryOptions<ReminderFilter>
): Promise<string[]> =>
  (await repository.listOwned(options)).data.map((reminder) => reminder.id);

const hasNoNull = (value: unknown): boolean =>
  value !== null &&
  (typeof value !== 'object' ||
    value instanceof Date ||
    Object.values(value).every(hasNoNull));

const writeChange = async (
  reminder: Reminder,
  change: (reminder: Reminder) => void
): Promise<void> => {
  const before = reminder.toPrimitives();
  change(reminder);
  reminder.syncVersion(
    await repository.updateWithDiff(before, reminder.toPrimitives())
  );
};

describe('MongoReminderRepository', () => {
  beforeAll(async () => {
    context = await createDbTestContext({
      reminderRepository: asClass(MongoReminderRepository).singleton()
    });
    db = context.db;
    await createRemindersCollection(db);
    repository =
      context.container.resolve<ReminderRepository>('reminderRepository');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  describe('create', () => {
    it('should store a bed reminder with no null field', async () => {
      const reminder = ReminderMother.pendingForBed();

      await repository.create(reminder);

      const document = await storedDocument(reminder.id);
      expect(document).not.toBeNull();
      expect(hasNoNull(document)).toBe(true);
      expect(document).not.toHaveProperty('plantInstanceId');
    });

    it('should reject an id already in use', async () => {
      const reminder = ReminderMother.pendingForBed();
      await repository.create(reminder);

      const again = repository.create(
        ReminderMother.pendingForBed({ id: reminder.id })
      );

      await expect(again).rejects.toBeInstanceOf(DomainConflictException);
    });
  });

  describe('findOwnedById', () => {
    it('should return the reminder to its owner', async () => {
      const reminder = ReminderMother.pendingForCrop({ notes: 'north side' });
      await repository.create(reminder);

      const found = await repository.findOwnedById(
        reminder.id,
        reminder.userId
      );

      expect(found?.toPrimitives()).toEqual(reminder.toPrimitives());
    });

    it('should not return the reminder to another user', async () => {
      const reminder = ReminderMother.pendingForBed();
      await repository.create(reminder);

      const found = await repository.findOwnedById(reminder.id, randomUserId());

      expect(found).toBeNull();
    });

    it('should return nothing for an unknown id', async () => {
      const found = await repository.findOwnedById(
        ReminderMother.pendingForBed().id,
        randomUserId()
      );

      expect(found).toBeNull();
    });
  });

  describe('listOwned', () => {
    it("should list only the owner's reminders", async () => {
      const userId = randomUserId();
      const own = ReminderMother.pendingForBed({ userId });
      await createAll([own, ReminderMother.pendingForBed()]);

      const ids = await listedIds(ownerOptions(userId));

      expect(ids).toEqual([own.id]);
    });

    it('should include both bounds of the due-day range', async () => {
      const userId = randomUserId();
      const [before, first, middle, last, after] = [
        '2026-12-01',
        '2026-12-02',
        '2026-12-04',
        '2026-12-08',
        '2026-12-09'
      ].map((scheduledDate) =>
        ReminderMother.pendingForBed({ userId, scheduledDate })
      ) as [Reminder, Reminder, Reminder, Reminder, Reminder];
      await createAll([before, first, middle, last, after]);

      const ids = await listedIds(
        ownerOptions(userId, {
          filter: { scheduledDate: { gte: '2026-12-02', lte: '2026-12-08' } }
        })
      );

      expect(ids).toEqual([first.id, middle.id, last.id]);
    });

    it('should filter by state, type, bed and crop', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const plantInstanceId = randomPlantInstanceId();
      const match = ReminderMother.forCrop(bedId, plantInstanceId, {
        userId,
        type: 'pruning'
      });
      await createAll([
        match,
        ReminderMother.forCrop(bedId, randomPlantInstanceId(), {
          userId,
          type: 'pruning'
        }),
        ReminderMother.forBed(bedId, { userId, type: 'watering' }),
        ReminderMother.completed({ userId, bedId, type: 'pruning' })
      ]);

      const ids = await listedIds(
        ownerOptions(userId, {
          filter: {
            status: { eq: 'pending' },
            type: { eq: 'pruning' },
            bedId: { eq: bedId },
            plantInstanceId: { eq: plantInstanceId }
          }
        })
      );

      expect(ids).toEqual([match.id]);
    });

    it('should sort by due day ascending by default and descending on request', async () => {
      const userId = randomUserId();
      const late = ReminderMother.pendingForBed({
        userId,
        scheduledDate: '2026-12-20'
      });
      const early = ReminderMother.pendingForBed({
        userId,
        scheduledDate: '2026-12-01'
      });
      await createAll([late, early]);

      const ascending = await listedIds(ownerOptions(userId));
      const descending = await listedIds(
        ownerOptions(userId, { sort: { scheduledDate: 'desc' } })
      );

      expect(ascending).toEqual([early.id, late.id]);
      expect(descending).toEqual([late.id, early.id]);
    });

    it.each(['asc', 'desc'] as const)(
      'should break same-day ties by id so %s pages never overlap',
      async (direction) => {
        const userId = randomUserId();
        const sameDay = Array.from({ length: 5 }, () =>
          ReminderMother.pendingForBed({ userId })
        );
        await createAll(sameDay);
        const sort = { scheduledDate: direction };

        const pages = await Promise.all(
          [1, 2, 3].map((page) =>
            listedIds(
              ownerOptions(userId, { sort, pagination: { page, limit: 2 } })
            )
          )
        );

        const expected = sameDay
          .map((reminder) => reminder.id)
          .sort((a, b) => (a < b ? -1 : 1));
        if (direction === 'desc') expected.reverse();
        expect(pages.flat()).toEqual(expected);
      }
    );
  });

  describe('listing plans', () => {
    const USER_COUNT = 3000;

    const seedAgenda = async (userId: string): Promise<void> => {
      const statuses = ['pending', 'completed', 'dismissed'] as const;
      const documents = Array.from({ length: USER_COUNT }, (_, index) => {
        const status = statuses[index % statuses.length] ?? 'pending';
        const scheduledDate = CalendarDate.parse('2026-01-01', 'day')
          .addDays(index % 365)
          .toString();

        return reminderPersistenceMapper.toMongoDocument(
          ReminderMother.pendingForBed({
            userId,
            scheduledDate,
            status,
            ...(status !== 'pending' && {
              resolvedAt: ReminderMother.RESOLVED_AT
            })
          })
        );
      });

      await reminders().insertMany(documents);
    };

    it('should serve the pending agenda of a week from the state index with no sort stage', async () => {
      const userId = randomUserId();
      await seedAgenda(userId);

      const stages = await planOfTheOnlyFind('reminders', () =>
        repository.listOwned(
          ownerOptions(userId, {
            filter: {
              status: { eq: 'pending' },
              scheduledDate: { gte: '2026-06-01', lte: '2026-06-07' }
            },
            pagination: { page: 1, limit: 25 }
          })
        )
      );

      const names = stages.map(({ stage }) => stage);
      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'reminders_userId_status_scheduledDate'
      });
      expect(names).not.toContain('COLLSCAN');
      expect(names).not.toContain('SORT');
    });

    it('should serve the unfiltered agenda from the due-day index with no sort stage', async () => {
      const userId = randomUserId();
      await seedAgenda(userId);

      const stages = await planOfTheOnlyFind('reminders', () =>
        repository.listOwned(
          ownerOptions(userId, { pagination: { page: 1, limit: 25 } })
        )
      );

      const names = stages.map(({ stage }) => stage);
      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'reminders_userId_scheduledDate'
      });
      expect(names).not.toContain('COLLSCAN');
      expect(names).not.toContain('SORT');
    });
  });

  describe('updateWithDiff', () => {
    it('should set the state and resolution time when a reminder is completed', async () => {
      const reminder = ReminderMother.pendingForBed();
      await repository.create(reminder);

      await writeChange(reminder, (current) => current.complete(ACTOR, AT));

      const document = await storedDocument(reminder.id);
      expect(document?.status).toBe('completed');
      expect(document?.resolvedAt).toEqual(AT);
      expect(document?.version).toBe(1);
    });

    it('should remove the resolution time and reason when a reminder is reopened', async () => {
      const reminder = ReminderMother.dismissedWithReason('rain');
      await repository.create(reminder);

      await writeChange(reminder, (current) => current.reopen(ACTOR, AT));

      const document = await storedDocument(reminder.id);
      expect(document?.status).toBe('pending');
      expect(document).not.toHaveProperty('resolvedAt');
      expect(document).not.toHaveProperty('dismissedReason');
    });

    it('should write nothing on a stale version', async () => {
      const reminder = ReminderMother.pendingForBed({ version: 2 });
      await repository.create(reminder);
      const stale = ReminderMother.pendingForBed({
        id: reminder.id,
        userId: reminder.userId,
        bedId: reminder.target.bedId,
        version: 1
      });

      const write = writeChange(stale, (current) =>
        current.dismiss(DismissalReason.create('rain'), ACTOR, AT)
      );

      await expect(write).rejects.toBeInstanceOf(DomainStaleVersionException);
      const document = await storedDocument(reminder.id);
      expect(document?.status).toBe('pending');
      expect(document?.version).toBe(2);
    });

    it('should set changed details and remove cleared notes', async () => {
      const reminder = ReminderMother.withNotes('old');
      await repository.create(reminder);

      await writeChange(reminder, (current) => {
        current.reschedule(
          CalendarDate.parse('2026-12-24', 'scheduledDate'),
          ACTOR,
          AT
        );
        current.retype('harvest', ACTOR, AT);
        current.changeNotes(null, ACTOR, AT);
      });

      const document = await storedDocument(reminder.id);
      expect(document?.scheduledDate).toBe('2026-12-24');
      expect(document?.type).toBe('harvest');
      expect(document).not.toHaveProperty('notes');
    });

    it('should keep the version when nothing changes', async () => {
      const reminder = ReminderMother.completed();
      await repository.create(reminder);

      await writeChange(reminder, (current) => current.complete(ACTOR, AT));

      const document = await storedDocument(reminder.id);
      expect(document?.version).toBe(0);
      expect(reminder.version).toBe(0);
    });
  });

  describe('delete', () => {
    it('should remove the reminder when the version matches', async () => {
      const reminder = ReminderMother.completed({ version: 3 });
      await repository.create(reminder);

      const deleted = await repository.delete(reminder.id, 3);

      expect(deleted).toBe(true);
      expect(await storedDocument(reminder.id)).toBeNull();
    });

    it('should keep the reminder on a stale version', async () => {
      const reminder = ReminderMother.pendingForBed({ version: 3 });
      await repository.create(reminder);

      const deleted = await repository.delete(reminder.id, 2);

      expect(deleted).toBe(false);
      expect(await storedDocument(reminder.id)).not.toBeNull();
    });
  });
});
