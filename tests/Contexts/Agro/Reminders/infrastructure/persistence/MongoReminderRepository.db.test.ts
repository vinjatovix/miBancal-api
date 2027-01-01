import { asClass } from 'awilix';
import { Binary, type Db, FindCursor } from 'mongodb';

import { up as createRemindersCollection } from '../../../../../../migrations/scripts/20261202120000-create-reminders-collection.js';
import { up as createRemindersAnomalyIndex } from '../../../../../../migrations/scripts/20261202130000-create-reminders-anomaly-index.js';
import { up as createRemindersCropIndex } from '../../../../../../migrations/scripts/20261208120000-create-reminders-crop-index.js';
import { up as createRemindersBedIndex } from '../../../../../../migrations/scripts/20261208130000-create-reminders-bed-index.js';
import { up as replaceRemindersCropIndex } from '../../../../../../migrations/scripts/20261209121000-replace-reminders-crop-index.js';
import { up as createSharedWorkIndexes } from '../../../../../../migrations/scripts/20261227120000-create-shared-work-indexes.js';
import { up as createEntryLinkIndexes } from '../../../../../../migrations/scripts/20270102120000-create-reminder-entry-link-indexes.js';
import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import type { BedReach } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/GardenReach.js';
import {
  type PlantInstanceId,
  randomPlantInstanceId
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { releaseCropsBySystem } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/releaseCropsBySystem.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderFilter } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderFilter.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import type {
  ReminderListOptions,
  ReminderRepository
} from '../../../../../../src/Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import { DismissalReason } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/DismissalReason.js';
import { ReminderNotes } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderNotes.js';
import { MongoReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import type { MongoReminderDocument } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/types/MongoReminderDocument.js';
import { reminderPersistenceMapper } from '../../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import {
  DomainConcurrentModificationException,
  DomainConflictException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import type { ArrayFilter } from '../../../../../../src/shared/domain/query/interfaces/ArrayFilter.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import {
  executionOfTheOnlyFind,
  planOfTheOnlyFind
} from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

let context: DbTestContext;
let repository: ReminderRepository;
let unitOfWork: UnitOfWork;
let db: Db;

const CROP_SET_INDEX = 'reminders_userId_plantInstanceIds_status_scheduledDate';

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

const ownReach = (ownerId: string): BedReach => ({ ownerId, sharedBeds: [] });

const idsWithin = async (
  reach: BedReach,
  options: ReminderListOptions = {}
): Promise<string[]> =>
  (await repository.listWithin(reach, options)).data.map(({ id }) => id);

const listedIds = (
  ownerId: string,
  options?: ReminderListOptions
): Promise<string[]> => idsWithin(ownReach(ownerId), options);

const idsOf = (found: Reminder[]): string[] =>
  found.map((reminder) => reminder.id).sort((a, b) => a.localeCompare(b));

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
    await createRemindersAnomalyIndex(db);
    await createRemindersCropIndex(db);
    await createRemindersBedIndex(db);
    await replaceRemindersCropIndex(db);
    await createSharedWorkIndexes(db);
    await createEntryLinkIndexes(db);
    repository =
      context.container.resolve<ReminderRepository>('reminderRepository');
    unitOfWork = context.container.resolve<UnitOfWork>('unitOfWork');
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
      expect(document).not.toHaveProperty('plantInstanceIds');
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

  describe('findOfAnyOwnerById', () => {
    it('should return the reminder of any owner', async () => {
      const reminder = ReminderMother.pendingForCrop({ notes: 'north side' });
      await repository.create(reminder);

      const found = await repository.findOfAnyOwnerById(reminder.id);

      expect(found?.toPrimitives()).toEqual(reminder.toPrimitives());
    });

    it('should return nothing for an unknown id', async () => {
      const found = await repository.findOfAnyOwnerById(
        ReminderMother.pendingForBed().id
      );

      expect(found).toBeNull();
    });
  });

  describe('listWithin the own garden', () => {
    it("should list only the owner's reminders", async () => {
      const userId = randomUserId();
      const own = ReminderMother.pendingForBed({ userId });
      await createAll([own, ReminderMother.pendingForBed()]);

      const ids = await listedIds(userId);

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

      const ids = await listedIds(userId, {
        filter: { scheduledDate: { gte: '2026-12-02', lte: '2026-12-08' } }
      });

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

      const ids = await listedIds(userId, {
        filter: {
          status: { eq: 'pending' },
          type: { eq: 'pruning' },
          bedId: { eq: bedId },
          plantInstanceIds: { has: plantInstanceId }
        }
      });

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

      const ascending = await listedIds(userId);
      const descending = await listedIds(userId, {
        sort: { scheduledDate: 'desc' }
      });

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
            listedIds(userId, { sort, pagination: { page, limit: 2 } })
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

  describe('listWithin several gardens', () => {
    const gardens = () => {
      const [reader, lucia, pedro] = [
        randomUserId(),
        randomUserId(),
        randomUserId()
      ];
      const [luciasBed, luciasOther, pedrosBed] = [
        randomBedId(),
        randomBedId(),
        randomBedId()
      ];
      const reach: BedReach = {
        ownerId: reader,
        sharedBeds: [
          { ownerId: lucia, bedIds: [luciasBed] },
          { ownerId: pedro, bedIds: [pedrosBed] }
        ]
      };

      return { reader, lucia, pedro, luciasBed, luciasOther, pedrosBed, reach };
    };

    it('should list the own reminders and those of the shared beds, and count both', async () => {
      const { reader, lucia, pedro, luciasBed, luciasOther, pedrosBed, reach } =
        gardens();
      const seen = [
        ReminderMother.pendingForBed({ userId: reader }),
        ReminderMother.forBed(luciasBed, { userId: lucia }),
        ReminderMother.forCrop(luciasBed, randomPlantInstanceId(), {
          userId: lucia
        }),
        ReminderMother.forBed(pedrosBed, { userId: pedro })
      ];
      await createAll([
        ...seen,
        ReminderMother.forBed(luciasOther, { userId: lucia }),
        ReminderMother.forBed(luciasBed, { userId: pedro }),
        ReminderMother.pendingForBed()
      ]);

      const page = await repository.listWithin(reach, {});

      expect(idsOf(page.data)).toEqual(idsOf(seen));
      expect(page.pagination.totalItems).toBe(seen.length);
    });

    it('should list only the shared ones for a reach without the own garden', async () => {
      const { reader, lucia, luciasBed, reach } = gardens();
      const shared = ReminderMother.forBed(luciasBed, { userId: lucia });
      await createAll([
        shared,
        ReminderMother.pendingForBed({ userId: reader })
      ]);

      const ids = await idsWithin({ sharedBeds: reach.sharedBeds });

      expect(ids).toEqual([shared.id]);
    });

    it('should answer an empty page without asking the database for an empty reach', async () => {
      await createAll([ReminderMother.pendingForBed()]);
      const find = jest.spyOn(FindCursor.prototype, 'toArray');

      try {
        const page = await repository.listWithin(
          { sharedBeds: [] },
          { pagination: { page: 2, limit: 10 } }
        );

        expect(page).toEqual({
          data: [],
          pagination: { page: 2, limit: 10, totalPages: 0, totalItems: 0 }
        });
        expect(find).not.toHaveBeenCalled();
      } finally {
        find.mockRestore();
      }
    });

    it('should return the items of an own and of a shared bed asked for together', async () => {
      const { reader, lucia, luciasBed, reach } = gardens();
      const ownBed = randomBedId();
      const wanted = [
        ReminderMother.forBed(ownBed, { userId: reader }),
        ReminderMother.forBed(luciasBed, { userId: lucia })
      ];
      await createAll([
        ...wanted,
        ReminderMother.pendingForBed({ userId: reader })
      ]);

      const page = await repository.listWithin(reach, {
        filter: { bedId: { in: [ownBed, luciasBed] } }
      });

      expect(idsOf(page.data)).toEqual(idsOf(wanted));
    });

    it('should not let a filter reach a bed that is not shared', async () => {
      const { lucia, luciasBed, luciasOther, reach } = gardens();
      await createAll([
        ReminderMother.forBed(luciasBed, { userId: lucia }),
        ReminderMother.forBed(luciasOther, { userId: lucia })
      ]);

      const ids = await idsWithin(reach, {
        filter: { bedId: { eq: luciasOther } }
      });

      expect(ids).toEqual([]);
    });

    it.each(['asc', 'desc'] as const)(
      'should return each reminder once in %s pages over several owners, also on one day',
      async (direction) => {
        const { reader, lucia, pedro, luciasBed, pedrosBed, reach } = gardens();
        const days = ['2026-12-05', '2026-12-05', '2026-12-08'];
        const all = days.flatMap((scheduledDate) => [
          ReminderMother.pendingForBed({ userId: reader, scheduledDate }),
          ReminderMother.forBed(luciasBed, { userId: lucia, scheduledDate }),
          ReminderMother.forBed(pedrosBed, { userId: pedro, scheduledDate })
        ]);
        await createAll(all);

        const pages = await Promise.all(
          all.map((_reminder, index) =>
            idsWithin(reach, {
              sort: { scheduledDate: direction },
              pagination: { page: index + 1, limit: 1 }
            })
          )
        );

        const orderOf = (reminder: Reminder): string =>
          `${reminder.scheduledDate.toString()}/${reminder.id}`;
        const expected = [...all]
          .sort((a, b) => (orderOf(a) < orderOf(b) ? -1 : 1))
          .map(({ id }) => id);
        if (direction === 'desc') expected.reverse();
        expect(pages.flat()).toEqual(expected);
      }
    );

    it.each<[string, ReminderFilter | undefined]>([
      ['without a filter', undefined],
      ['of one state', { status: { eq: 'pending' } }],
      ['of one bed', { bedId: { eq: randomBedId() } }],
      ['of one crop', { plantInstanceIds: { has: randomPlantInstanceId() } }]
    ])(
      'should read the shared agenda %s without scanning the collection',
      async (_case, filter) => {
        const { reader, lucia, luciasBed, reach } = gardens();
        await reminders().insertMany(
          Array.from({ length: 600 }, (_unused, index) =>
            reminderPersistenceMapper.toMongoDocument(
              index % 2 === 0
                ? ReminderMother.pendingForBed({ userId: reader })
                : ReminderMother.forBed(luciasBed, { userId: lucia })
            )
          )
        );

        const stages = await planOfTheOnlyFind('reminders', () =>
          repository.listWithin(reach, {
            ...(filter && { filter }),
            pagination: { page: 1, limit: 25 }
          })
        );

        expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      }
    );
  });

  describe('notes written by someone else', () => {
    it('should store the mark and remove it, without null, when the creator writes again', async () => {
      const reminder = ReminderMother.withNotes('first');
      await repository.create(reminder);
      const write = (notes: string, actor: string): Promise<void> =>
        writeChange(reminder, (changed) =>
          changed.changeNotes(ReminderNotes.create(notes), actor, AT)
        );

      await write('second', 'another-gardener');
      expect(await storedDocument(reminder.id)).toHaveProperty(
        'notesByOther',
        true
      );

      await write('third', ReminderMother.ACTOR);
      expect(await storedDocument(reminder.id)).not.toHaveProperty(
        'notesByOther'
      );
    });
  });

  describe('the entries of the work of a reminder', () => {
    const recordedEntryIds = [
      randomCultivationLogEntryId(),
      randomCultivationLogEntryId()
    ];
    const storedIds = recordedEntryIds.map((id) => toMongoId(id));

    it('should be stored by a creation as UUID binaries and read back', async () => {
      const reminder = ReminderMother.completed({ recordedEntryIds });

      await repository.create(reminder);

      expect((await storedDocument(reminder.id))?.recordedEntryIds).toEqual(
        storedIds
      );
      expect(
        (await repository.findOfAnyOwnerById(reminder.id))?.toPrimitives()
      ).toEqual(reminder.toPrimitives());
    });

    it('should be stored by an update, and removed without null when it is reopened', async () => {
      const reminder = ReminderMother.pendingForBed();
      await repository.create(reminder);

      await writeChange(reminder, (pending) => {
        pending.completeWithWork(recordedEntryIds, ACTOR, AT);
      });

      expect((await storedDocument(reminder.id))?.recordedEntryIds).toEqual(
        storedIds
      );
      expect(
        (await repository.findOfAnyOwnerById(reminder.id))?.toPrimitives()
      ).toEqual(reminder.toPrimitives());

      await writeChange(reminder, (completed) => {
        completed.reopen(ACTOR, AT);
      });

      const reopened = await storedDocument(reminder.id);
      expect(reopened).not.toHaveProperty('recordedEntryIds');
      expect(hasNoNull(reopened)).toBe(true);
    });
  });

  describe('listing by crop', () => {
    const twoCrops = (): [PlantInstanceId, PlantInstanceId] => [
      randomPlantInstanceId(),
      randomPlantInstanceId()
    ];

    it('should list every reminder whose set holds the crop', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const [c, d] = twoCrops();
      const wanted = [
        ReminderMother.forCrops(bedId, [c, d], { userId }),
        ReminderMother.forCrop(bedId, c, { userId })
      ];
      await createAll([
        ...wanted,
        ReminderMother.forCrop(bedId, d, { userId }),
        ReminderMother.forBed(bedId, { userId })
      ]);

      const ids = await listedIds(userId, {
        filter: { plantInstanceIds: { has: c } }
      });

      expect([...ids].sort((a, b) => a.localeCompare(b))).toEqual(
        idsOf(wanted)
      );
    });

    it('should list a set holding several of the crops asked for once', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const [c, d] = twoCrops();
      const e = randomPlantInstanceId();
      const both = ReminderMother.forCrops(bedId, [c, d], { userId });
      const onlyD = ReminderMother.forCrop(bedId, d, { userId });
      await createAll([
        both,
        onlyD,
        ReminderMother.forCrop(bedId, e, { userId })
      ]);

      const ids = await listedIds(userId, {
        filter: { plantInstanceIds: { hasAny: [c, d] } }
      });

      expect([...ids].sort((a, b) => a.localeCompare(b))).toEqual(
        idsOf([both, onlyD])
      );
    });

    it('should combine the crop filter with state, bed, sort and pagination', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const c = randomPlantInstanceId();
      const early = ReminderMother.forCrop(bedId, c, {
        userId,
        scheduledDate: '2026-12-01'
      });
      const late = ReminderMother.forCrops(
        bedId,
        [randomPlantInstanceId(), c],
        {
          userId,
          scheduledDate: '2026-12-20'
        }
      );
      await createAll([
        early,
        late,
        ReminderMother.forCrop(bedId, c, {
          userId,
          status: 'completed',
          resolvedAt: ReminderMother.RESOLVED_AT
        }),
        ReminderMother.forCrop(randomBedId(), c, { userId })
      ]);

      const page = await repository.listWithin(ownReach(userId), {
        filter: {
          status: { eq: 'pending' },
          bedId: { eq: bedId },
          plantInstanceIds: { has: c }
        },
        sort: { scheduledDate: 'desc' },
        pagination: { page: 1, limit: 1 }
      });

      expect(page.data.map((reminder) => reminder.id)).toEqual([late.id]);
      expect(page.pagination.totalItems).toBe(2);
    });

    const conditions: Array<
      [string, (c: string, d: string) => ArrayFilter<string>]
    > = [
      ['one crop', (c) => ({ has: c })],
      ['several crops', (c, d) => ({ hasAny: [c, d] })]
    ];

    it.each(conditions)(
      'should read the reminders of %s from the crop set index, examining only what it returns',
      async (_case, condition) => {
        const userId = randomUserId();
        const [c, d] = twoCrops();
        const otherCrops = Array.from({ length: 3000 }, (_, index) =>
          reminderPersistenceMapper.toMongoDocument(
            ReminderMother.pendingForCrop({
              userId,
              scheduledDate: CalendarDate.parse('2026-01-01', 'day')
                .addDays(index % 365)
                .toString()
            })
          )
        );
        const wanted = [
          ReminderMother.pendingForCrop({ userId, plantInstanceIds: [c, d] }),
          ReminderMother.pendingForCrop({ userId, plantInstanceIds: [c] })
        ];
        await reminders().insertMany([
          ...otherCrops,
          ...wanted.map((reminder) =>
            reminderPersistenceMapper.toMongoDocument(reminder)
          )
        ]);

        let listed: string[] = [];
        const { stages, totalDocsExamined } = await executionOfTheOnlyFind(
          'reminders',
          async () => {
            listed = await listedIds(userId, {
              filter: { plantInstanceIds: condition(c, d) },
              pagination: { page: 1, limit: 25 }
            });
          }
        );

        expect(listed).toHaveLength(wanted.length);
        expect(stages).toContainEqual({
          stage: 'IXSCAN',
          indexName: CROP_SET_INDEX
        });
        expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
        expect(totalDocsExamined).toBe(wanted.length);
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
        repository.listWithin(ownReach(userId), {
          filter: {
            status: { eq: 'pending' },
            scheduledDate: { gte: '2026-06-01', lte: '2026-06-07' }
          },
          pagination: { page: 1, limit: 25 }
        })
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
        repository.listWithin(ownReach(userId), {
          pagination: { page: 1, limit: 25 }
        })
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

  describe('findAllOwnedBy', () => {
    it("returns every reminder of the owner, whatever its status, and none of another user's", async () => {
      const userId = randomUserId();
      const own = [
        ReminderMother.pendingForBed({ userId }),
        ReminderMother.completed({ userId }),
        ReminderMother.dismissed({ userId })
      ];
      await createAll([
        ...own,
        ReminderMother.pendingForBed({ userId: randomUserId() })
      ]);

      const found = await repository.findAllOwnedBy(userId);

      expect(idsOf(found)).toEqual(idsOf(own));
      expect(
        found
          .map((reminder) => reminder.status)
          .sort((a, b) => a.localeCompare(b))
      ).toEqual(['completed', 'dismissed', 'pending']);
    });

    it('returns an empty list for a user who owns no reminder', async () => {
      await createAll([ReminderMother.pendingForBed()]);

      await expect(repository.findAllOwnedBy(randomUserId())).resolves.toEqual(
        []
      );
    });
  });

  describe('findAllPlannedForOthersBy', () => {
    const EDITOR = { userId: randomUserId(), username: 'marta' };

    const signedBy = (createdBy: string, userId?: string): Reminder =>
      ReminderMother.writtenBy(
        { createdBy, updatedBy: createdBy },
        ReminderMother.bedPrimitives({
          ...(userId !== undefined && { userId })
        })
      );

    it('returns what the person created in the gardens of others, whoever owns them', async () => {
      const planned = [signedBy('marta'), signedBy('marta')];
      await createAll([
        ...planned,
        signedBy('marta', EDITOR.userId),
        signedBy('martana'),
        signedBy('mar'),
        ReminderMother.writtenBy({ createdBy: 'owner', updatedBy: 'marta' })
      ]);

      const found = await repository.findAllPlannedForOthersBy(EDITOR);

      expect(idsOf(found)).toEqual(idsOf(planned));
    });

    it('leaves out the reminders that the system signs with the same text', async () => {
      const followUp = ReminderMother.systemFollowUp(randomReminderId());
      await createAll([followUp]);

      expect(
        await repository.findAllPlannedForOthersBy({
          userId: EDITOR.userId,
          username: followUp.toPrimitives().metadata.createdBy
        })
      ).toEqual([]);
    });

    it('does not read the whole collection', async () => {
      await createAll([signedBy('marta')]);

      const stages = await planOfTheOnlyFind('reminders', () =>
        repository.findAllPlannedForOthersBy(EDITOR)
      );

      expect(stages.map(({ stage }) => stage)).toContain('IXSCAN');
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    });
  });

  describe('findPendingForBed', () => {
    it('should return every pending bed reminder of the bed, of any type, and none resolved nor of its crops', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const pending = [
        ReminderMother.forBed(bedId, { userId }),
        ReminderMother.forBed(bedId, { userId, type: 'fertilization' }),
        ReminderMother.forBed(bedId, { userId, type: 'harvest' })
      ];
      await createAll([
        ...pending,
        ReminderMother.completed({ userId, bedId }),
        ReminderMother.dismissed({ userId, bedId }),
        ReminderMother.forCrop(bedId, randomPlantInstanceId(), { userId })
      ]);

      const found = await repository.findPendingForBed(userId, bedId);

      expect(idsOf(found)).toEqual(idsOf(pending));
      expect(found.every((reminder) => reminder.isPending())).toBe(true);
    });

    it('should leave out reminders of other beds and of other gardeners', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const own = ReminderMother.forBed(bedId, { userId });
      await createAll([
        own,
        ReminderMother.forBed(randomBedId(), { userId }),
        ReminderMother.forBed(bedId, { userId: randomUserId() })
      ]);

      const found = await repository.findPendingForBed(userId, bedId);

      expect(idsOf(found)).toEqual([own.id]);
    });

    it("should read only the bed's pending reminders from the bed index", async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const otherBeds = Array.from({ length: 3000 }, (_, index) =>
        reminderPersistenceMapper.toMongoDocument(
          ReminderMother.pendingForBed({
            userId,
            scheduledDate: CalendarDate.parse('2026-01-01', 'day')
              .addDays(index % 365)
              .toString()
          })
        )
      );
      const ofTheBed = [
        ReminderMother.forBed(bedId, { userId }),
        ReminderMother.forBed(bedId, { userId, type: 'pruning' })
      ];
      await reminders().insertMany([
        ...otherBeds,
        ...ofTheBed.map((reminder) =>
          reminderPersistenceMapper.toMongoDocument(reminder)
        )
      ]);

      const { stages, totalDocsExamined } = await executionOfTheOnlyFind(
        'reminders',
        () => repository.findPendingForBed(userId, bedId)
      );

      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'reminders_userId_bedId_status_scheduledDate'
      });
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(totalDocsExamined).toBe(ofTheBed.length);
    });

    const seedBedAmongOthers = async (
      userId: string,
      bedId: string
    ): Promise<void> => {
      await reminders().insertMany(
        Array.from({ length: 3000 }, (_, index) =>
          reminderPersistenceMapper.toMongoDocument(
            ReminderMother.pendingForBed({
              userId,
              ...(index % 100 === 0 && { bedId }),
              scheduledDate: CalendarDate.parse('2026-01-01', 'day')
                .addDays(index % 365)
                .toString()
            })
          )
        )
      );
    };

    const bedAgendaPlan = async (userId: string, filter: ReminderFilter) =>
      planOfTheOnlyFind('reminders', () =>
        repository.listWithin(ownReach(userId), {
          filter,
          pagination: { page: 1, limit: 25 }
        })
      );

    it('should serve the agenda of one bed in one state from the bed index with no sort stage', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      await seedBedAmongOthers(userId, bedId);

      const stages = await bedAgendaPlan(userId, {
        bedId: { eq: bedId },
        status: { eq: 'pending' }
      });

      const names = stages.map(({ stage }) => stage);
      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'reminders_userId_bedId_status_scheduledDate'
      });
      expect(names).not.toContain('COLLSCAN');
      expect(names).not.toContain('SORT');
    });

    it('should read the agenda of one bed in every state from the bed index', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      await seedBedAmongOthers(userId, bedId);

      const stages = await bedAgendaPlan(userId, { bedId: { eq: bedId } });

      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'reminders_userId_bedId_status_scheduledDate'
      });
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    });
  });

  describe('findPendingWithCropsForBed', () => {
    it('should return every pending crop-scoped reminder of the bed, of any type, and none resolved nor of bed scope', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const cropA = randomPlantInstanceId();
      const cropB = randomPlantInstanceId();
      const pending = [
        ReminderMother.forCrop(bedId, cropA, { userId }),
        ReminderMother.forCrops(bedId, [cropA, cropB], {
          userId,
          type: 'fertilization'
        })
      ];
      await createAll([
        ...pending,
        ReminderMother.forBed(bedId, { userId }),
        ReminderMother.forCrop(bedId, cropA, {
          userId,
          status: 'completed',
          resolvedAt: ReminderMother.RESOLVED_AT
        }),
        ReminderMother.forCrop(bedId, cropB, {
          userId,
          status: 'dismissed',
          resolvedAt: ReminderMother.RESOLVED_AT
        })
      ]);

      const found = await repository.findPendingWithCropsForBed(userId, bedId);

      expect(idsOf(found)).toEqual(idsOf(pending));
      expect(
        found.every(
          (reminder) =>
            reminder.isPending() && reminder.target.scope === 'crops'
        )
      ).toBe(true);
    });

    it('should leave out reminders of other beds and of other gardeners', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const own = ReminderMother.forCrop(bedId, randomPlantInstanceId(), {
        userId
      });
      await createAll([
        own,
        ReminderMother.forCrop(randomBedId(), randomPlantInstanceId(), {
          userId
        }),
        ReminderMother.forCrop(bedId, randomPlantInstanceId(), {
          userId: randomUserId()
        })
      ]);

      const found = await repository.findPendingWithCropsForBed(userId, bedId);

      expect(idsOf(found)).toEqual([own.id]);
    });

    it("should read only the bed's pending crop reminders from the bed index", async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const otherBeds = Array.from({ length: 3000 }, (_, index) =>
        reminderPersistenceMapper.toMongoDocument(
          ReminderMother.pendingForCrop({
            userId,
            scheduledDate: CalendarDate.parse('2026-01-01', 'day')
              .addDays(index % 365)
              .toString()
          })
        )
      );
      const ofTheBed = [
        ReminderMother.forCrop(bedId, randomPlantInstanceId(), { userId }),
        ReminderMother.forCrop(bedId, randomPlantInstanceId(), {
          userId,
          type: 'pruning'
        })
      ];
      const otherReminders = [
        ...Array.from({ length: 50 }, () =>
          reminderPersistenceMapper.toMongoDocument(
            ReminderMother.pendingForCrop({
              userId: randomUserId(),
              bedId,
              scheduledDate: '2026-06-01'
            })
          )
        ),
        reminderPersistenceMapper.toMongoDocument(
          ReminderMother.forBed(bedId, { userId })
        ),
        reminderPersistenceMapper.toMongoDocument(
          ReminderMother.forCrop(bedId, randomPlantInstanceId(), {
            userId,
            status: 'completed',
            resolvedAt: ReminderMother.RESOLVED_AT
          })
        ),
        reminderPersistenceMapper.toMongoDocument(
          ReminderMother.forCrop(bedId, randomPlantInstanceId(), {
            userId,
            status: 'dismissed',
            resolvedAt: ReminderMother.RESOLVED_AT
          })
        )
      ];
      await reminders().insertMany([
        ...otherBeds,
        ...otherReminders,
        ...ofTheBed.map((reminder) =>
          reminderPersistenceMapper.toMongoDocument(reminder)
        )
      ]);

      const { stages, totalDocsExamined } = await executionOfTheOnlyFind(
        'reminders',
        () => repository.findPendingWithCropsForBed(userId, bedId)
      );

      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'reminders_userId_bedId_status_scheduledDate'
      });
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(totalDocsExamined).toBeLessThanOrEqual(ofTheBed.length + 1);
    });
  });

  describe('findPendingForCrops', () => {
    it('should return every pending reminder of the crop and none already resolved', async () => {
      const userId = randomUserId();
      const plantInstanceId = randomPlantInstanceId();
      const bedId = randomBedId();
      const pending = [
        ReminderMother.forCrop(bedId, plantInstanceId, { userId }),
        ReminderMother.forCrop(bedId, plantInstanceId, {
          userId,
          scheduledDate: '2026-12-20'
        }),
        ReminderMother.forCrop(bedId, plantInstanceId, {
          userId,
          type: 'fertilization'
        })
      ];
      await createAll([
        ...pending,
        ReminderMother.forCrop(bedId, plantInstanceId, {
          userId,
          status: 'completed',
          resolvedAt: ReminderMother.RESOLVED_AT
        }),
        ReminderMother.forCrop(bedId, plantInstanceId, {
          userId,
          status: 'dismissed',
          resolvedAt: ReminderMother.RESOLVED_AT
        })
      ]);

      const found = await repository.findPendingForCrops(userId, [
        plantInstanceId
      ]);

      expect(idsOf(found)).toEqual(idsOf(pending));
      expect(found.every((reminder) => reminder.isPending())).toBe(true);
    });

    it('should leave out reminders of other gardeners, of the bed and of other crops', async () => {
      const userId = randomUserId();
      const plantInstanceId = randomPlantInstanceId();
      const bedId = randomBedId();
      const own = ReminderMother.forCrop(bedId, plantInstanceId, { userId });
      await createAll([
        own,
        ReminderMother.forCrop(bedId, plantInstanceId, {
          userId: randomUserId()
        }),
        ReminderMother.forBed(bedId, { userId }),
        ReminderMother.forCrop(bedId, randomPlantInstanceId(), { userId })
      ]);

      const found = await repository.findPendingForCrops(userId, [
        plantInstanceId
      ]);

      expect(idsOf(found)).toEqual([own.id]);
    });

    it('should find a reminder of the crop planned in a bed it has left', async () => {
      const userId = randomUserId();
      const plantInstanceId = randomPlantInstanceId();
      const plannedInOldBed = ReminderMother.forCrop(
        randomBedId(),
        plantInstanceId,
        { userId }
      );
      await createAll([plannedInOldBed]);

      const found = await repository.findPendingForCrops(userId, [
        plantInstanceId
      ]);

      expect(idsOf(found)).toEqual([plannedInOldBed.id]);
    });

    it('should return a set holding several of the crops asked for once', async () => {
      const userId = randomUserId();
      const first = randomPlantInstanceId();
      const second = randomPlantInstanceId();
      const both = ReminderMother.forCrops(randomBedId(), [first, second], {
        userId
      });
      await createAll([both]);

      const found = await repository.findPendingForCrops(userId, [
        first,
        second
      ]);

      expect(found.map((reminder) => reminder.id)).toEqual([both.id]);
    });

    it('should read the reminders of the crop from the crop set index', async () => {
      const userId = randomUserId();
      const plantInstanceId = randomPlantInstanceId();
      const otherCrops = Array.from({ length: 3000 }, (_, index) =>
        reminderPersistenceMapper.toMongoDocument(
          ReminderMother.pendingForCrop({
            userId,
            scheduledDate: CalendarDate.parse('2026-01-01', 'day')
              .addDays(index % 365)
              .toString()
          })
        )
      );
      await reminders().insertMany([
        ...otherCrops,
        reminderPersistenceMapper.toMongoDocument(
          ReminderMother.pendingForCrop({
            userId,
            plantInstanceIds: [randomPlantInstanceId(), plantInstanceId]
          })
        )
      ]);

      const { stages, totalDocsExamined } = await executionOfTheOnlyFind(
        'reminders',
        () => repository.findPendingForCrops(userId, [plantInstanceId])
      );

      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: CROP_SET_INDEX
      });
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(totalDocsExamined).toBe(1);
    });

    it('should return the pending reminders of every crop asked for', async () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const first = randomPlantInstanceId();
      const second = randomPlantInstanceId();
      const wanted = [
        ReminderMother.forCrop(bedId, first, { userId }),
        ReminderMother.forCrop(bedId, second, { userId })
      ];
      await createAll([
        ...wanted,
        ReminderMother.forCrop(bedId, randomPlantInstanceId(), { userId })
      ]);

      const found = await repository.findPendingForCrops(userId, [
        first,
        second
      ]);

      expect(idsOf(found)).toEqual(idsOf(wanted));
    });

    it('should return nothing without asking the database when no crop is given', async () => {
      const userId = randomUserId();
      await createAll([ReminderMother.pendingForCrop({ userId })]);
      const find = jest.spyOn(FindCursor.prototype, 'toArray');

      try {
        const found = await repository.findPendingForCrops(userId, []);

        expect(found).toEqual([]);
        expect(find).not.toHaveBeenCalled();
      } finally {
        find.mockRestore();
      }
    });

    it("should leave out another gardener's reminder for a crop with the same id", async () => {
      const userId = randomUserId();
      const plantInstanceId = randomPlantInstanceId();
      await createAll([
        ReminderMother.forCrop(randomBedId(), plantInstanceId, {
          userId: randomUserId()
        })
      ]);

      const found = await repository.findPendingForCrops(userId, [
        plantInstanceId
      ]);

      expect(found).toEqual([]);
    });
  });

  describe('findPendingFollowUpsOf', () => {
    it('finds both parts that follow the same reminder, and nothing else', async () => {
      const userId = randomUserId();
      const previous = randomReminderId();
      const parts = [
        ReminderMother.systemFollowUp(previous, { userId }),
        ReminderMother.systemFollowUp(previous, { userId })
      ];
      const completed = ReminderMother.systemFollowUp(previous, { userId });
      completed.complete(ACTOR, AT);
      await createAll([
        ...parts,
        completed,
        ReminderMother.systemFollowUp(randomReminderId(), { userId }),
        ReminderMother.systemFollowUp(previous, { userId: randomUserId() }),
        ReminderMother.pendingForBed({ userId })
      ]);

      expect(
        idsOf(await repository.findPendingFollowUpsOf(userId, [previous]))
      ).toEqual(idsOf(parts));
      expect(await repository.findPendingFollowUpsOf(userId, [])).toEqual([]);
    });

    it('reads only the pending reminders of the owner, from the state index', async () => {
      const userId = randomUserId();
      const previous = randomReminderId();
      const beds = [randomBedId(), randomBedId(), randomBedId()];
      const finished = Array.from({ length: 3000 }, (_, index) =>
        ReminderMother.completed({
          userId,
          bedId: beds[index % beds.length] ?? randomBedId(),
          scheduledDate: CalendarDate.parse('2026-01-01', 'day')
            .addDays(index % 365)
            .toString()
        })
      );
      const pending = beds.map((bedId) =>
        ReminderMother.pendingForBed({ userId, bedId })
      );
      const next = ReminderMother.systemFollowUp(previous, { userId });
      await reminders().insertMany(
        [...finished, ...pending, next].map((reminder) =>
          reminderPersistenceMapper.toMongoDocument(reminder)
        )
      );

      const { stages, totalDocsExamined } = await executionOfTheOnlyFind(
        'reminders',
        () => repository.findPendingFollowUpsOf(userId, [previous])
      );

      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'reminders_userId_status_scheduledDate'
      });
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(totalDocsExamined).toBe(pending.length + 1);
    });
  });

  describe('findClosedByEntry', () => {
    const entry = { id: randomCultivationLogEntryId(), recordedAt: AT };

    const closedBySystem = (
      overrides: ReminderOverrides,
      by = entry
    ): Reminder => {
      const reminder = ReminderMother.pendingForBed(overrides);
      reminder.completeBySystem(ReminderMother.SYSTEM_AT, by);

      return reminder;
    };

    const completedWithWork = (
      overrides: ReminderOverrides,
      { id, recordedAt } = entry
    ): Reminder => {
      const reminder = ReminderMother.pendingForBed(overrides);
      reminder.completeWithWork(
        [randomCultivationLogEntryId(), id],
        ACTOR,
        recordedAt
      );

      return reminder;
    };

    it('finds those closed by the entry through each link, and nothing else', async () => {
      const userId = randomUserId();
      const stranger = randomUserId();
      const recordedAgain = { ...entry, recordedAt: ReminderMother.SYSTEM_AT };
      const another = { ...entry, id: randomCultivationLogEntryId() };
      const dismissed = ReminderMother.pendingForBed({ userId });
      dismissed.dismissBySystem('anomalyRecovered', AT, entry);
      const closed = [
        closedBySystem({ userId }),
        completedWithWork({ userId }),
        dismissed
      ];
      await createAll([
        ...closed,
        closedBySystem({ userId: stranger }),
        completedWithWork({ userId: stranger }),
        closedBySystem({ userId }, recordedAgain),
        completedWithWork({ userId }, recordedAgain),
        closedBySystem({ userId }, another),
        completedWithWork({ userId }, another),
        ReminderMother.completedBySystem({ userId }),
        ReminderMother.pendingForBed({ userId })
      ]);

      expect(idsOf(await repository.findClosedByEntry(userId, entry))).toEqual(
        idsOf(closed)
      );
    });

    it('reads each link from its own index among many other reminders of the owner', async () => {
      const userId = randomUserId();
      const beds = [randomBedId(), randomBedId(), randomBedId()];
      const others = Array.from({ length: 1000 }, (_, index) => {
        const overrides = { userId, bedId: beds[index % beds.length]! };
        const another = { ...entry, id: randomCultivationLogEntryId() };
        const build = [
          () => ReminderMother.completed(overrides),
          () => closedBySystem(overrides, another),
          () => completedWithWork(overrides, another)
        ][index % 3]!;

        return build();
      });
      const closed = [
        closedBySystem({ userId }),
        completedWithWork({ userId })
      ];
      await reminders().insertMany(
        [...others, ...closed].map((reminder) =>
          reminderPersistenceMapper.toMongoDocument(reminder)
        )
      );

      const { stages, totalDocsExamined } = await executionOfTheOnlyFind(
        'reminders',
        () => repository.findClosedByEntry(userId, entry)
      );

      for (const indexName of [
        'reminders_userId_resolvedByEntry',
        'reminders_userId_recordedEntryIds'
      ]) {
        expect(stages).toContainEqual({ stage: 'IXSCAN', indexName });
      }
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(totalDocsExamined).toBe(closed.length);
    });

    it('writes the link with its id as a UUID binary and removes it without a null', async () => {
      const reminder = ReminderMother.pendingForBed();
      await repository.create(reminder);

      await writeChange(reminder, (pending) => {
        pending.completeBySystem(ReminderMother.SYSTEM_AT, entry);
      });

      expect((await storedDocument(reminder.id))?.resolvedByEntry).toEqual({
        id: toMongoId(entry.id),
        recordedAt: entry.recordedAt
      });
      expect(
        idsOf(await repository.findClosedByEntry(reminder.userId, entry))
      ).toEqual([reminder.id]);

      await writeChange(reminder, (completed) => {
        completed.reopen(ACTOR, AT);
      });

      const reopened = await storedDocument(reminder.id);
      expect(reopened).not.toHaveProperty('resolvedByEntry');
      expect(hasNoNull(reopened)).toBe(true);
    });
  });

  describe('following crops to another bed', () => {
    const movedTo = async (
      reminder: Reminder,
      bedId: string
    ): Promise<MongoReminderDocument | null> => {
      await repository.create(reminder);
      await repository.updateWithDiff(reminder.toPrimitives(), {
        ...reminder.toPrimitives(),
        bedId
      });

      return storedDocument(reminder.id);
    };

    const expectUuidBinary = (value: unknown): void => {
      expect(value).toBeInstanceOf(Binary);
      expect((value as Binary).sub_type).toBe(Binary.SUBTYPE_UUID);
    };

    it('should store the new bed as a UUID binary that the lists find', async () => {
      const ownerId = randomUserId();
      const [from, to] = [randomBedId(), randomBedId()];
      const reminder = ReminderMother.forCrops(
        from,
        [randomPlantInstanceId()],
        { userId: ownerId }
      );

      const document = await movedTo(reminder, to);

      expectUuidBinary(document?.bedId);
      expect(
        await listedIds(ownerId, { filter: { bedId: { eq: to } } })
      ).toEqual([reminder.id]);
      expect(
        await listedIds(ownerId, { filter: { bedId: { eq: from } } })
      ).toEqual([]);
      expect(
        await idsWithin({ sharedBeds: [{ ownerId, bedIds: [to] }] })
      ).toEqual([reminder.id]);
      expect(
        await idsWithin({ sharedBeds: [{ ownerId, bedIds: [from] }] })
      ).toEqual([]);
    });

    it('should let the pending search of a bed find the changed bed', async () => {
      const userId = randomUserId();
      const [from, to] = [randomBedId(), randomBedId()];
      const reminder = ReminderMother.forBed(from, { userId });

      const document = await movedTo(reminder, to);

      expectUuidBinary(document?.bedId);
      expect(idsOf(await repository.findPendingForBed(userId, to))).toEqual([
        reminder.id
      ]);
      expect(await repository.findPendingForBed(userId, from)).toEqual([]);
    });

    it('should read the reminders of a thousand crops from an index, never the whole collection', async () => {
      const userId = randomUserId();
      const cropIds = Array.from({ length: 1000 }, () =>
        randomPlantInstanceId()
      );
      await reminders().insertMany(
        Array.from({ length: 3000 }, (_, index) => {
          const cropId = cropIds[index];

          return reminderPersistenceMapper.toMongoDocument(
            ReminderMother.pendingForCrop({
              userId,
              ...(cropId !== undefined && { plantInstanceIds: [cropId] })
            })
          );
        })
      );

      const { stages } = await executionOfTheOnlyFind('reminders', () =>
        repository.findPendingForCrops(userId, cropIds)
      );

      const names = stages.map(({ stage }) => stage);
      expect(names).toContain('IXSCAN');
      expect(names).not.toContain('COLLSCAN');
    });
  });

  describe('releasing crops', () => {
    const releaseRetrying = async (
      userId: string,
      cropId: string,
      attemptsLeft = 5
    ): Promise<void> => {
      try {
        await unitOfWork.run(async () => {
          const found = await repository.findPendingForCrops(userId, [cropId]);
          await releaseCropsBySystem(
            found,
            [cropId],
            'instanceRemoved',
            AT,
            repository
          );
        });
      } catch (error) {
        if (
          !(error instanceof DomainConcurrentModificationException) ||
          attemptsLeft === 0
        ) {
          throw error;
        }
        await releaseRetrying(userId, cropId, attemptsLeft - 1);
      }
    };

    it('should store a shrunk set as UUID binaries that the crop lookup still finds', async () => {
      const userId = randomUserId();
      const [a, b, c] = [
        randomPlantInstanceId(),
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ];
      const reminder = ReminderMother.forCrops(randomBedId(), [a, b, c], {
        userId
      });
      await repository.create(reminder);

      await writeChange(reminder, (current) =>
        current.releaseCrops([b], 'instanceRemoved', AT)
      );

      const document = await storedDocument(reminder.id);
      expect(document?.plantInstanceIds).toHaveLength(2);
      for (const id of document?.plantInstanceIds ?? []) {
        expect(id).toBeInstanceOf(Binary);
        expect((id as Binary).sub_type).toBe(Binary.SUBTYPE_UUID);
      }
      expect(document?.version).toBe(1);
      const found = await repository.findPendingForCrops(userId, [c]);
      expect(found.map((stored) => stored.target.plantInstanceIds)).toEqual([
        [a, c]
      ]);
    });

    it('should apply two concurrent removals from one set, each once', async () => {
      const userId = randomUserId();
      const [a, b, c] = [
        randomPlantInstanceId(),
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ];
      const reminder = ReminderMother.forCrops(randomBedId(), [a, b, c], {
        userId
      });
      await repository.create(reminder);

      await Promise.all([
        releaseRetrying(userId, a),
        releaseRetrying(userId, b)
      ]);

      const stored = await repository.findOfAnyOwnerById(reminder.id);
      expect(stored?.target.plantInstanceIds).toEqual([c]);
      expect(stored?.version).toBe(reminder.version + 2);
      expect(stored?.status).toBe('pending');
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

  describe('anomaly link', () => {
    const linked = (
      userId: string,
      anomalySlug: string,
      overrides: Parameters<typeof ReminderMother.ofType>[1] = {}
    ): Reminder =>
      ReminderMother.ofType('treatment', { userId, anomalySlug, ...overrides });

    it('should store and load the anomaly slug', async () => {
      const reminder = linked(randomUserId(), 'aphid');
      await repository.create(reminder);

      const document = await storedDocument(reminder.id);
      const found = await repository.findOfAnyOwnerById(reminder.id);

      expect(document?.anomalySlug).toBe('aphid');
      expect(found?.anomalySlug).toBe('aphid');
    });

    it.each<[string, NonNullable<ReminderFilter['anomaly']>]>([
      ['one anomaly', { eq: 'aphid' }],
      ['several anomalies', { in: ['aphid', 'powdery-mildew'] }]
    ])(
      "should list only the owner's pending reminders linked to %s",
      async (_case, anomaly) => {
        const userId = randomUserId();
        const aphid = linked(userId, 'aphid', { scheduledDate: '2026-12-09' });
        const mildew = linked(userId, 'powdery-mildew', {
          scheduledDate: '2026-12-07'
        });
        await createAll([
          aphid,
          mildew,
          linked(userId, 'aphid', {
            status: 'completed',
            resolvedAt: ReminderMother.RESOLVED_AT
          }),
          linked(userId, 'whitefly'),
          linked(randomUserId(), 'aphid'),
          ReminderMother.pendingForBed({ userId })
        ]);
        const expected = anomaly.eq === undefined ? [mildew, aphid] : [aphid];

        const ids = await listedIds(userId, {
          filter: { anomaly, status: { eq: 'pending' } }
        });

        expect(ids).toEqual(expected.map((reminder) => reminder.id));
      }
    );

    it('should combine the anomaly filter with the day range, sort and pagination', async () => {
      const userId = randomUserId();
      const planned = [
        '2026-12-01',
        '2026-12-03',
        '2026-12-05',
        '2026-12-20'
      ].map((scheduledDate) => linked(userId, 'aphid', { scheduledDate }));
      await createAll(planned);

      const ids = await listedIds(userId, {
        filter: {
          anomaly: { eq: 'aphid' },
          scheduledDate: { gte: '2026-12-01', lte: '2026-12-10' }
        },
        sort: { scheduledDate: 'desc' },
        pagination: { page: 2, limit: 2 }
      });

      expect(ids).toEqual([planned[0]?.id]);
    });

    it('should match a slug shaped like a UUID as the text it is stored as', async () => {
      const userId = randomUserId();
      const uuidShapedSlug = '0b5d1c3e-8f1a-4c2b-9d3e-7a6b5c4d3e2f';
      const reminder = linked(userId, uuidShapedSlug);
      await repository.create(reminder);

      const byEq = await listedIds(userId, {
        filter: { anomaly: { eq: uuidShapedSlug } }
      });
      const byIn = await listedIds(userId, {
        filter: { anomaly: { in: [uuidShapedSlug] } }
      });

      expect(byEq).toEqual([reminder.id]);
      expect(byIn).toEqual([reminder.id]);
    });

    it('should return an empty page for a slug no reminder names', async () => {
      const userId = randomUserId();
      await repository.create(linked(userId, 'aphid'));

      const ids = await listedIds(userId, {
        filter: { anomaly: { eq: 'thrips' } }
      });

      expect(ids).toEqual([]);
    });

    describe('plans', () => {
      const UNLINKED_COUNT = 3000;

      const seedOwner = async (userId: string): Promise<void> => {
        const unlinked = Array.from({ length: UNLINKED_COUNT }, (_, index) =>
          reminderPersistenceMapper.toMongoDocument(
            ReminderMother.pendingForBed({
              userId,
              type: 'treatment',
              scheduledDate: CalendarDate.parse('2026-01-01', 'day')
                .addDays(index % 365)
                .toString()
            })
          )
        );
        const linkedDocuments = ['aphid', 'powdery-mildew', 'whitefly'].map(
          (slug) =>
            reminderPersistenceMapper.toMongoDocument(linked(userId, slug))
        );

        await reminders().insertMany([...unlinked, ...linkedDocuments]);
      };

      it.each<[string, Omit<ReminderFilter, 'userId'>]>([
        ['one anomaly', { anomaly: { eq: 'aphid' } }],
        ['several anomalies', { anomaly: { in: ['aphid', 'whitefly'] } }],
        [
          'one anomaly and a state',
          { anomaly: { eq: 'aphid' }, status: { eq: 'pending' } }
        ],
        [
          'several anomalies and a state',
          {
            anomaly: { in: ['aphid', 'whitefly'] },
            status: { eq: 'pending' }
          }
        ]
      ])(
        'should serve the listing by %s from the anomaly index',
        async (_case, filter) => {
          const userId = randomUserId();
          await seedOwner(userId);

          const stages = await planOfTheOnlyFind('reminders', () =>
            repository.listWithin(ownReach(userId), {
              filter,
              pagination: { page: 1, limit: 25 }
            })
          );

          expect(stages).toContainEqual({
            stage: 'IXSCAN',
            indexName: 'reminders_userId_anomalySlug_status_scheduledDate'
          });
          expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
        }
      );
    });
  });

  describe('system fields', () => {
    it.each([
      [
        'an anomaly risk',
        () => ReminderMother.systemAnomalyRisk('emergenceWindow', 'aphid')
      ],
      ['a follow-up', () => ReminderMother.systemFollowUp(randomReminderId())],
      ['a deferral', () => ReminderMother.deferred(['2026-12-08'])],
      [
        'a resolution code',
        () => ReminderMother.dismissedBySystem('bedEmptied')
      ]
    ])('should store and load %s with no null field', async (_case, build) => {
      const reminder = build();
      await repository.create(reminder);

      const document = await storedDocument(reminder.id);
      const found = await repository.findOfAnyOwnerById(reminder.id);

      expect(hasNoNull(document)).toBe(true);
      expect(found?.toPrimitives()).toEqual(reminder.toPrimitives());
    });

    it('should store the previous reminder of a follow-up as a UUID binary', async () => {
      const reminder = ReminderMother.systemFollowUp(randomReminderId());
      await repository.create(reminder);

      const document = await storedDocument(reminder.id);

      expect(document?.cause).toHaveProperty('kind', 'followUp');
      expect(document?.cause).toHaveProperty(
        'previousReminderId',
        expect.any(Binary)
      );
    });

    it('should keep the first day when a deferred reminder is deferred again', async () => {
      const reminder = ReminderMother.deferred(['2026-12-07'], {
        scheduledDate: '2026-12-05'
      });
      await repository.create(reminder);

      await writeChange(reminder, (current) =>
        current.defer(
          CalendarDate.parse('2026-12-09', 'scheduledDate'),
          'rain',
          AT
        )
      );

      const document = await storedDocument(reminder.id);
      expect(document?.scheduledDate).toBe('2026-12-09');
      expect(document?.deferral).toEqual({
        originalDate: '2026-12-05',
        reason: 'rain'
      });
      expect(document?.version).toBe(1);
    });

    it.each([
      [
        'a deferral',
        (reminder: Reminder) =>
          reminder.defer(
            CalendarDate.parse('2026-12-20', 'scheduledDate'),
            'rain',
            AT
          )
      ],
      ['a completion', (reminder: Reminder) => reminder.completeBySystem(AT)],
      [
        'a dismissal',
        (reminder: Reminder) => reminder.dismissBySystem('riskSubsided', AT)
      ]
    ])(
      'should advance the version when the system saves %s',
      async (_case, change) => {
        const reminder = ReminderMother.pendingForBed();
        await repository.create(reminder);

        await writeChange(reminder, change);

        const document = await storedDocument(reminder.id);
        expect(document?.version).toBe(1);
        expect(document?.metadata.updatedBy).toBe('system');
        expect(hasNoNull(document)).toBe(true);
      }
    );

    it.each([
      [
        'the deferral when the owner moves the day',
        () => ReminderMother.deferred(['2026-12-08']),
        (reminder: Reminder) =>
          reminder.reschedule(
            CalendarDate.parse('2026-12-15', 'scheduledDate'),
            ACTOR,
            AT
          ),
        'deferral'
      ],
      [
        'the resolution code when the owner reopens',
        () => ReminderMother.completedBySystem(),
        (reminder: Reminder) => reminder.reopen(ACTOR, AT),
        'resolutionCode'
      ]
    ])(
      'should remove %s and advance the version',
      async (_case, build, change, field) => {
        const reminder = build();
        await repository.create(reminder);

        await writeChange(reminder, change);

        const document = await storedDocument(reminder.id);
        expect(document).not.toHaveProperty(field);
        expect(document?.version).toBe(1);
      }
    );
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
