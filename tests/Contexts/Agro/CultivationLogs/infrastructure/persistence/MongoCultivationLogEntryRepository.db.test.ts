import { asClass } from 'awilix';
import { Binary, Collection, type Db } from 'mongodb';

import { up as createCultivationLogEntries } from '../../../../../../migrations/scripts/20261218120000-create-cultivation-log-entries-collection.js';
import { up as createFilterIndexes } from '../../../../../../migrations/scripts/20261219120000-create-cultivation-log-entries-filter-indexes.js';
import { up as backfillSnapshots } from '../../../../../../migrations/scripts/20261221120000-backfill-cultivation-log-snapshots.js';
import { up as createSharedWorkIndexes } from '../../../../../../migrations/scripts/20261227120000-create-shared-work-indexes.js';
import { up as createCropSetsIndex } from '../../../../../../migrations/scripts/20261229120000-create-cultivation-log-crop-sets-index.js';
import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { createCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type {
  CultivationLogFilter,
  CultivationLogPageQuery,
  CultivationLogPosition,
  CultivationLogScope,
  CultivationLogType,
  TransplantDetails
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import type { CultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import type { MongoCultivationLogEntryDocument } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/types/MongoCultivationLogEntryDocument.js';
import { cultivationLogEntryPersistenceMapper } from '../../../../../../src/Contexts/Agro/CultivationLogs/mappers/cultivationLogEntryPersistenceMapper.js';
import {
  type LocationId,
  randomLocationId
} from '../../../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import type { GardenReach } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/GardenReach.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { UnitOfWork } from '../../../../../../src/Contexts/shared/application/interfaces/index.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { toMongoId } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import type { DayRange } from '../../../../../../src/shared/domain/query/interfaces/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import {
  executionOfTheOnlyFind,
  type FindExecution,
  planOfTheOnlyFind
} from '../../../../../shared/infrastructure/persistence/mongo/queryPlan.js';
import { rejectedArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../../domain/mothers/CultivationLogEntryMother.js';

const EARLIEST_ID = createCultivationLogEntryId(
  '00000000-0000-7000-8000-000000000001'
);
const MIDDLE_ID = createCultivationLogEntryId(
  '00000000-0000-7000-8000-000000000002'
);
const LATEST_ID = createCultivationLogEntryId(
  '00000000-0000-7000-8000-000000000003'
);

const FIRST_DAY = '2026-11-03';
const LAST_DAY = '2026-11-05';

const scopeForType = (type: CultivationLogType): CultivationLogScope => {
  if (type === 'transplant') return 'instance';
  if (type === 'prickingOut' || type === 'thinning') return 'crops';
  return 'bed';
};

const DAY_RANGES: [string, DayRange][] = [
  ['both bounds', { gte: FIRST_DAY, lte: LAST_DAY }],
  ['only a first day', { gte: FIRST_DAY }],
  ['only a last day', { lte: LAST_DAY }]
];

const isWithin = ({ gte, lte }: DayRange, date: string): boolean =>
  (gte === undefined || date >= gte) && (lte === undefined || date <= lte);

const CROP_INDEXES = [
  'cultivation_log_entries_userId_plantInstanceId_date',
  'cultivation_log_entries_userId_plantInstanceIds_date'
];

const manyCrops = (count: number): string[] =>
  Array.from({ length: count }, () => randomPlantInstanceId());

type PlannedQuery = {
  direction: 'asc' | 'desc';
  after?: CultivationLogPosition;
  days?: DayRange;
};

type CropPlanCase = [label: string, cropIds: string[], query: PlannedQuery];

const cropPlanCases = (
  choices: readonly [label: string, cropIds: string[]][],
  inside: Record<'asc' | 'desc', CultivationLogPosition>,
  week: DayRange
): CropPlanCase[] =>
  choices.flatMap(([label, cropIds]) =>
    (['desc', 'asc'] as const).flatMap((direction) =>
      [undefined, inside[direction]].flatMap((after) =>
        [undefined, week].map((days): CropPlanCase => [
          `${label}, ${direction}${after ? ', after a position' : ''}${days ? ', in a week' : ''}`,
          cropIds,
          { direction, ...(after && { after }), ...(days && { days }) }
        ])
      )
    )
  );

const expectOnlyEntriesOf = (
  cropIds: readonly string[],
  seeded: readonly CultivationLogEntry[],
  { stages, totalKeysExamined, totalDocsExamined }: FindExecution,
  branches: number
): void => {
  const names = stages.map(({ stage }) => stage);
  const named = seeded
    .map(
      ({ namedCropIds = [] }) =>
        namedCropIds.filter((id) => cropIds.includes(id)).length
    )
    .filter((count) => count > 0);
  const keys = named.reduce((sum, count) => sum + count, 0);

  expect(names).not.toContain('SORT');
  expect(names).not.toContain('COLLSCAN');
  expect(totalDocsExamined).toBeLessThanOrEqual(named.length + 2 * branches);
  expect(totalKeysExamined).toBeLessThanOrEqual(keys + 2 * branches);
};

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
    await createFilterIndexes(db);
    await createSharedWorkIndexes(db);
    await createCropSetsIndex(db);
    repository = context.container.resolve('cultivationLogEntryRepository');
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  const storeAll = async (
    entries: readonly CultivationLogEntry[]
  ): Promise<void> => {
    await db
      .collection<MongoCultivationLogEntryDocument>('cultivation_log_entries')
      .insertMany(
        entries.map((entry) =>
          cultivationLogEntryPersistenceMapper.toMongoDocument(entry)
        )
      );
  };

  const pageFrom = (
    reach: GardenReach,
    query: Partial<CultivationLogPageQuery> = {}
  ) =>
    repository.findPageSeenFrom(reach, {
      direction: 'desc',
      limit: 100,
      ...query
    });

  const pageOf = (
    userId: string,
    query: Partial<CultivationLogPageQuery> = {}
  ) => pageFrom({ ownerId: userId, shared: [] }, query);

  const listedIds = async (
    userId: string,
    query: Partial<CultivationLogPageQuery> = {}
  ): Promise<string[]> =>
    (await pageOf(userId, query)).entries.map(({ id }) => id);

  describe('createMany', () => {
    it('stores both sides of a handover and reads back every field', async () => {
      const departure = CultivationLogEntryMother.handover('departure');
      const arrival = CultivationLogEntryMother.handover('arrival');

      await repository.createMany([departure, arrival]);

      for (const entry of [departure, arrival]) {
        const [stored] = await repository.findAllOwnedBy(entry.userId);
        expect(stored?.toPrimitives()).toEqual(entry.toPrimitives());
      }
    });

    it('writes nothing for an empty list', async () => {
      const insertMany = jest.spyOn(Collection.prototype, 'insertMany');

      await repository.createMany([]);

      expect(insertMany).not.toHaveBeenCalled();
      insertMany.mockRestore();
    });

    it('leaves no entry when the unit of work fails', async () => {
      const entry = CultivationLogEntryMother.handover('departure');

      await expect(
        context.container.resolve<UnitOfWork>('unitOfWork').run(async () => {
          await repository.createMany([entry]);
          throw new DomainConflictException('The handover failed');
        })
      ).rejects.toThrow(DomainConflictException);

      expect(await storedDocument(entry.id)).toBeNull();
    });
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

  describe('the species of a bed entry', () => {
    it('stores the plant of a bed harvest as a UUID binary', async () => {
      const plantId = randomPlantId();
      const harvest = CultivationLogEntryMother.of(
        { type: 'harvest', scope: 'bed' },
        { plantId }
      );

      await repository.create(harvest);

      const stored = (await storedDocument(harvest.id))?.plantId;
      expect(stored).toBeInstanceOf(Binary);
      expect(stored).toEqual(toMongoId(plantId));
    });

    it('leaves no plant field for a bed pruning that names no plant', async () => {
      const pruning = CultivationLogEntryMother.of(
        { type: 'pruning', scope: 'bed' },
        {},
        'minimum'
      );

      await repository.create(pruning);

      const document = await storedDocument(pruning.id);
      expect(document).not.toBeNull();
      expect(document).not.toHaveProperty('plantId');
    });

    it('refuses to read a stored bed harvest that names no plant', async () => {
      const harvest = CultivationLogEntryMother.of({
        type: 'harvest',
        scope: 'bed'
      });
      const { plantId: _plant, ...withoutSpecies } =
        cultivationLogEntryPersistenceMapper.toMongoDocument(harvest);
      await db
        .collection<MongoCultivationLogEntryDocument>('cultivation_log_entries')
        .insertOne(withoutSpecies);

      const errors = await rejectedArgumentErrorsOf(
        repository.findAllOwnedBy(harvest.userId)
      );

      expect(Object.keys(errors)).toEqual(['plantId']);
    });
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

  describe('findAllRecordedForOthersBy', () => {
    const EDITOR = { userId: randomUserId(), username: 'marta' };

    const recordedBy = (author: string, userId?: string): CultivationLogEntry =>
      CultivationLogEntryMother.of(
        { type: 'watering', scope: 'bed' },
        { recordedBy: author, ...(userId !== undefined && { userId }) }
      );

    it('returns what the person recorded in the gardens of others, whoever owns them', async () => {
      const recorded = [recordedBy('marta'), recordedBy('marta')];
      await createAll([
        ...recorded,
        recordedBy('marta', EDITOR.userId),
        recordedBy('martana'),
        recordedBy('mar')
      ]);

      const found = await repository.findAllRecordedForOthersBy(EDITOR);

      expect(new Set(found.map(({ id }) => id))).toEqual(
        new Set(recorded.map(({ id }) => id))
      );
    });

    it('does not read the whole collection', async () => {
      await createAll([recordedBy('marta')]);

      const stages = await planOfTheOnlyFind('cultivation_log_entries', () =>
        repository.findAllRecordedForOthersBy(EDITOR)
      );

      expect(stages.map(({ stage }) => stage)).toContain('IXSCAN');
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
    });
  });

  describe('findOwnedById', () => {
    it('gives the entry of its owner with every field', async () => {
      const entry = CultivationLogEntryMother.forCrop();
      await createAll([
        entry,
        CultivationLogEntryMother.forCrop({ userId: entry.userId })
      ]);

      const found = await repository.findOwnedById(entry.id, entry.userId);

      expect(found?.toPrimitives()).toEqual(entry.toPrimitives());
    });

    it('finds nothing for the entry of another user', async () => {
      const entry = CultivationLogEntryMother.forBed();
      await repository.create(entry);

      expect(
        await repository.findOwnedById(entry.id, randomUserId())
      ).toBeNull();
    });

    it('finds nothing for an unknown id', async () => {
      expect(
        await repository.findOwnedById(LATEST_ID, randomUserId())
      ).toBeNull();
    });
  });

  describe('findLaterThan', () => {
    const DAY = CalendarDate.parse('2026-12-10', 'date');

    it('gives only the entries of the owner and the type about a later day', async () => {
      const userId = randomUserId();
      const nextDay = CultivationLogEntryMother.forBed({
        userId,
        date: '2026-12-11'
      });
      const muchLater = CultivationLogEntryMother.of(
        { type: 'watering', scope: 'instance' },
        { userId, date: '2027-03-01' }
      );
      await createAll([
        muchLater,
        nextDay,
        CultivationLogEntryMother.forBed({ userId, date: '2026-12-10' }),
        CultivationLogEntryMother.forBed({ userId, date: '2026-12-09' }),
        CultivationLogEntryMother.forCrop({ userId, date: '2026-12-11' }),
        CultivationLogEntryMother.forBed({ date: '2026-12-11' })
      ]);

      const later = await repository.findLaterThan(userId, 'watering', DAY);

      expect(new Set(later.map((entry) => entry.toPrimitives()))).toEqual(
        new Set([nextDay.toPrimitives(), muchLater.toPrimitives()])
      );
    });

    it('sees an entry stored by the transaction it runs in', async () => {
      const entry = CultivationLogEntryMother.forBed({ date: '2026-12-11' });

      const later = await context.container
        .resolve<UnitOfWork>('unitOfWork')
        .run(async () => {
          await repository.create(entry);
          return repository.findLaterThan(entry.userId, 'watering', DAY);
        });

      expect(later.map(({ id }) => id)).toEqual([entry.id]);
    });

    it('reads only the later entries through the index by type and day', async () => {
      const userId = randomUserId();
      await storeAll(
        Array.from({ length: 300 }, (_, index) =>
          CultivationLogEntryMother.forBed({
            userId,
            date: CalendarDate.parse('2026-02-16', 'date')
              .addDays(index)
              .toString()
          })
        )
      );

      const { stages, totalKeysExamined } = await executionOfTheOnlyFind(
        'cultivation_log_entries',
        () => repository.findLaterThan(userId, 'watering', DAY)
      );

      expect(stages).toContainEqual({
        stage: 'IXSCAN',
        indexName: 'cultivation_log_entries_userId_type_date'
      });
      expect(stages.map(({ stage }) => stage)).not.toContain('COLLSCAN');
      expect(totalKeysExamined).toBeLessThanOrEqual(4);
    });
  });

  describe('findPageSeenFrom by the owner', () => {
    const INDEX_BY_FILTER = {
      none: 'cultivation_log_entries_userId_date',
      scope: 'cultivation_log_entries_userId_date',
      type: 'cultivation_log_entries_userId_type_date',
      bedId: 'cultivation_log_entries_userId_bedId_date'
    } as const;

    const dayAfter = (start: string, days: number): string =>
      new Date(Date.parse(start) + days * 86_400_000)
        .toISOString()
        .slice(0, 10);

    const oneEntryPerDay = (
      userId: string,
      count: number
    ): CultivationLogEntry[] =>
      Array.from({ length: count }, (_, index) =>
        CultivationLogEntryMother.forBed({
          userId,
          date: dayAfter('2020-01-01', index)
        })
      );

    const walkedIds = async (
      userId: string,
      query: Partial<CultivationLogPageQuery>
    ): Promise<string[]> => {
      const ids: string[] = [];
      let after: CultivationLogPosition | undefined;
      do {
        const page = await pageOf(userId, {
          ...query,
          ...(after && { after })
        });
        ids.push(...page.entries.map(({ id }) => id));
        after = page.next;
      } while (after);

      return ids;
    };

    it.each([
      ['desc', 100],
      ['asc', 100],
      ['desc', 1],
      ['asc', 1]
    ] as const)(
      'orders by day, then by the order of recording, then by id (%s, pages of %i)',
      async (direction, limit) => {
        const userId = randomUserId();
        const early = new Date('2026-12-11T08:00:00.000Z');
        const late = new Date('2026-12-11T08:00:00.001Z');
        const oldestFirst = [
          CultivationLogEntryMother.forBed({
            userId,
            date: '2026-12-09',
            recordedAt: new Date('2026-12-12T08:00:00.000Z')
          }),
          CultivationLogEntryMother.forBed({
            id: EARLIEST_ID,
            userId,
            recordedAt: early
          }),
          CultivationLogEntryMother.forBed({
            id: LATEST_ID,
            userId,
            recordedAt: early
          }),
          CultivationLogEntryMother.forBed({
            id: MIDDLE_ID,
            userId,
            recordedAt: late
          })
        ];
        await createAll([...oldestFirst].reverse());
        const expected = oldestFirst.map(({ id }) => id as string);
        if (direction === 'desc') expected.reverse();

        expect(await walkedIds(userId, { direction, limit })).toEqual(expected);
      }
    );

    it.each(DAY_RANGES)(
      'gives each entry of a range of days once, page after page (%s)',
      async (_label, date) => {
        const userId = randomUserId();
        const oldestFirst = [2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6].map(
          (day, index) =>
            CultivationLogEntryMother.forBed({
              userId,
              date: `2026-11-0${day}`,
              recordedAt: new Date(Date.UTC(2026, 10, 20, index))
            })
        );
        await storeAll(oldestFirst);
        const expected = oldestFirst
          .filter((entry) => isWithin(date, entry.date.toString()))
          .map(({ id }) => id as string);

        for (const limit of [1, 2]) {
          expect(
            await walkedIds(userId, {
              filter: { date },
              limit,
              direction: 'asc'
            })
          ).toEqual(expected);
          expect(
            await walkedIds(userId, {
              filter: { date },
              limit,
              direction: 'desc'
            })
          ).toEqual(expected.toReversed());
        }
      }
    );

    it('gives each entry of two crops in a range of days once, page after page', async () => {
      const userId = randomUserId();
      const [crop, other, third] = [
        randomPlantInstanceId(),
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ];
      const oldestFirst = [1, 2, 2, 3, 3, 4].flatMap((day, index) => {
        const when = (order: number) => ({
          userId,
          date: `2026-11-0${day}`,
          recordedAt: new Date(Date.UTC(2026, 10, 20, index, order))
        });

        return [
          CultivationLogEntryMother.forCrops({
            ...when(0),
            plantInstanceIds: [other, crop]
          }),
          CultivationLogEntryMother.forCrop({
            ...when(1),
            plantInstanceId: crop
          }),
          CultivationLogEntryMother.forBed(when(2)),
          CultivationLogEntryMother.forCrops({
            ...when(3),
            plantInstanceIds: [third]
          }),
          CultivationLogEntryMother.forCrops({
            ...when(4),
            plantInstanceIds: [other, third]
          })
        ];
      });
      await storeAll(oldestFirst);
      const expected = oldestFirst
        .filter(
          (entry) =>
            isWithin(
              { gte: '2026-11-02', lte: '2026-11-03' },
              entry.date.toString()
            ) && entry.namedCropIds?.some((id) => id === crop || id === other)
        )
        .map(({ id }) => id as string);
      const filter = {
        plantInstanceId: { in: [crop, other] },
        date: { gte: '2026-11-02', lte: '2026-11-03' }
      };

      expect(expected).toHaveLength(12);
      for (const limit of [1, 2]) {
        expect(
          await walkedIds(userId, { filter, limit, direction: 'asc' })
        ).toEqual(expected);
        expect(
          await walkedIds(userId, { filter, limit, direction: 'desc' })
        ).toEqual(expected.toReversed());
      }
    });

    it('leaves out the entries of another user, also after a position', async () => {
      const own = CultivationLogEntryMother.forBed({ date: '2026-12-01' });
      const foreign = CultivationLogEntryMother.forBed({ date: '2026-12-02' });
      await createAll([
        own,
        foreign,
        CultivationLogEntryMother.forBed({
          userId: foreign.userId,
          date: '2026-12-01'
        })
      ]);

      expect(await listedIds(own.userId)).toEqual([own.id]);
      expect(await listedIds(own.userId, { after: foreign.position })).toEqual([
        own.id
      ]);
    });

    it('gives no entry and no next position for an empty log', async () => {
      expect(await pageOf(randomUserId())).toEqual({ entries: [] });
    });

    it('names the last entry as next only when more entries follow', async () => {
      const userId = randomUserId();
      const entries = oneEntryPerDay(userId, 3);
      await storeAll(entries);

      const partial = await pageOf(userId, { limit: 2 });
      const exact = await pageOf(userId, { limit: 3 });

      expect(partial.entries).toHaveLength(2);
      expect(partial.next).toEqual(entries[1]?.position);
      expect(exact.entries).toHaveLength(3);
      expect(exact).not.toHaveProperty('next');
    });

    it('goes on right after a position whose entry was deleted', async () => {
      const userId = randomUserId();
      const entries = oneEntryPerDay(userId, 4);
      await storeAll(entries);
      const { next } = await pageOf(userId, { limit: 2 });
      await repository.deleteOwned(next?.id ?? '', userId);

      expect(
        await listedIds(userId, { limit: 2, ...(next && { after: next }) })
      ).toEqual([entries[1]?.id, entries[0]?.id]);
    });

    it('gives each entry once while others are recorded and deleted between pages', async () => {
      const userId = randomUserId();
      const entries = Array.from({ length: 1000 }, (_, index) =>
        CultivationLogEntryMother.forBed({
          userId,
          date: dayAfter('2026-01-01', index % 90),
          recordedAt: new Date(Date.UTC(2026, 5, 1) + (index % 7))
        })
      );
      await storeAll(entries);
      const deleted = new Set<string>();
      const seen: string[] = [];

      let after: CultivationLogPosition | undefined;
      do {
        const page = await pageOf(userId, { ...(after && { after }) });
        seen.push(...page.entries.map(({ id }) => id));
        after = page.next;

        const toDelete = [
          seen.at(-1),
          entries.find(({ id }) => !seen.includes(id) && !deleted.has(id))?.id
        ].filter((id) => id !== undefined);
        for (const id of toDelete) {
          await repository.deleteOwned(id, userId);
          deleted.add(id);
        }
        await createAll(
          ['2026-01-01', '2026-03-31'].map((date) =>
            CultivationLogEntryMother.forBed({ userId, date })
          )
        );
      } while (after);

      const keptForTheWholeWalk = entries
        .map(({ id }) => id as string)
        .filter((id) => !deleted.has(id));
      const seenOnce = new Set(seen);
      expect(seenOnce.size).toBe(seen.length);
      expect(keptForTheWholeWalk.filter((id) => !seenOnce.has(id))).toEqual([]);
    });

    it('neither skips nor repeats a sowing that loses a crop between pages', async () => {
      const userId = randomUserId();
      const sowings = Array.from({ length: 5 }, () =>
        CultivationLogEntryMother.sowing({ userId })
      );
      await createAll(sowings);
      const { entries: firstPage, next } = await pageOf(userId, { limit: 2 });

      await repository.writeCropStarts({
        created: [],
        changed: sowings.map((entry) =>
          entry.withCrops(entry.cropsSnapshot.slice(1))
        ),
        deleted: []
      });
      const { entries: rest } = await pageOf(userId, {
        ...(next && { after: next })
      });

      expect(
        [...firstPage, ...rest]
          .map(({ id }) => id)
          .toSorted((a, b) => a.localeCompare(b))
      ).toEqual(
        sowings.map(({ id }) => id).toSorted((a, b) => a.localeCompare(b))
      );
    });

    describe('with filters', () => {
      const userId = randomUserId();
      const bedId = randomBedId();
      const crop = randomPlantInstanceId();
      const watering = CultivationLogEntryMother.forBed({
        userId,
        bedId,
        date: '2026-12-01'
      });
      const cropPruning = CultivationLogEntryMother.forCrop({
        userId,
        bedId,
        plantInstanceId: crop,
        date: '2026-12-02'
      });
      const treatment = CultivationLogEntryMother.of(
        { type: 'treatment', scope: 'bed' },
        { userId, date: '2026-12-03' }
      );
      const arrival = CultivationLogEntryMother.of(
        { type: 'transplant', scope: 'instance' },
        {
          userId,
          bedId,
          details: { fromBedId: treatment.bedId, toBedId: bedId },
          date: '2026-12-04'
        }
      );

      beforeEach(async () => {
        await createAll([
          watering,
          cropPruning,
          treatment,
          arrival,
          CultivationLogEntryMother.forCrop({ bedId, plantInstanceId: crop })
        ]);
      });

      it.each<[string, CultivationLogFilter, CultivationLogEntry[]]>([
        ['one type', { type: { eq: 'treatment' } }, [treatment]],
        [
          'several types',
          { type: { in: ['watering', 'treatment'] } },
          [treatment, watering]
        ],
        ['a scope', { scope: { eq: 'bed' } }, [treatment, watering]],
        [
          'a bed, with its crops and the crops moved into it',
          { bedId: { eq: bedId } },
          [arrival, cropPruning, watering]
        ],
        [
          'the bed a crop left, without its move',
          { bedId: { eq: treatment.bedId } },
          [treatment]
        ],
        [
          'several beds',
          { bedId: { in: [bedId, treatment.bedId] } },
          [arrival, treatment, cropPruning, watering]
        ],
        ['a crop', { plantInstanceId: { eq: crop } }, [cropPruning]],
        [
          'a bed and a scope together',
          { bedId: { eq: bedId }, scope: { eq: 'instance' } },
          [arrival, cropPruning]
        ]
      ])('gives only the entries of %s', async (_label, filter, expected) => {
        expect(await listedIds(userId, { filter })).toEqual(
          expected.map(({ id }) => id)
        );
      });

      describe('and sets of crops', () => {
        const [other, third] = [
          randomPlantInstanceId(),
          randomPlantInstanceId()
        ];
        const setOf = (
          plantInstanceIds: string[],
          overrides: EntryOverrides = {}
        ): CultivationLogEntry =>
          CultivationLogEntryMother.forCrops({
            userId,
            bedId,
            plantInstanceIds,
            ...overrides
          });
        const both = setOf([other, crop], { date: '2026-12-11' });
        const elsewhere = setOf([crop, third], {
          date: '2026-12-13',
          bedId: treatment.bedId
        });
        const withoutTheCrop = setOf([other, third], { date: '2026-12-14' });
        const handedOver = (['arrival', 'departure'] as const).map(
          (direction) =>
            CultivationLogEntryMother.handover(direction, {
              userId,
              bedId,
              date: '2026-12-15',
              cropsSnapshot: [
                { plantInstanceId: crop, plantId: randomPlantId() }
              ]
            })
        );
        const byCrop = { plantInstanceId: { eq: crop } };

        beforeEach(async () => {
          await createAll([both, elsewhere, withoutTheCrop, ...handedOver]);
        });

        it.each<[string, CultivationLogFilter, CultivationLogEntry[]]>([
          ['one crop', byCrop, [elsewhere, both, cropPruning]],
          [
            'two crops that share a set',
            { plantInstanceId: { in: [crop, other] } },
            [withoutTheCrop, elsewhere, both, cropPruning]
          ],
          [
            'another crop of the bed',
            { plantInstanceId: { eq: randomPlantInstanceId() } },
            []
          ],
          [
            'a crop and a type',
            { ...byCrop, type: { eq: 'pruning' } },
            [cropPruning]
          ],
          [
            'a crop and the scope of the sets',
            { ...byCrop, scope: { eq: 'crops' } },
            [elsewhere, both]
          ],
          [
            'a crop and a bed',
            { ...byCrop, bedId: { eq: bedId } },
            [both, cropPruning]
          ],
          [
            'a crop and a range of days',
            { ...byCrop, date: { gte: '2026-12-02', lte: '2026-12-11' } },
            [both, cropPruning]
          ],
          [
            'a crop and everything else',
            {
              ...byCrop,
              type: { in: ['watering', 'harvest'] },
              scope: { eq: 'crops' },
              bedId: { eq: bedId },
              date: { gte: '2026-12-10', lte: '2026-12-13' }
            },
            [both]
          ],
          [
            'the scope of the sets',
            { scope: { eq: 'crops' } },
            [withoutTheCrop, elsewhere, both]
          ],
          [
            'a bed and a type',
            { bedId: { eq: bedId }, type: { eq: 'watering' } },
            [withoutTheCrop, both, watering]
          ]
        ])('gives only the entries of %s', async (_label, filter, expected) => {
          expect(await listedIds(userId, { filter })).toEqual(
            expected.map(({ id }) => id)
          );
        });
      });

      it('starts after the position under the filter', async () => {
        expect(
          await listedIds(userId, {
            filter: { bedId: { eq: bedId } },
            after: treatment.position
          })
        ).toEqual([cropPruning.id, watering.id]);
      });

      describe('and a range of days', () => {
        const onDays = (day: string, laterDay: string) => {
          const work = (date: string) => ({
            watering: CultivationLogEntryMother.forBed({ userId, bedId, date }),
            treatment: CultivationLogEntryMother.of(
              { type: 'treatment', scope: 'instance' },
              {
                userId,
                bedId: treatment.bedId,
                plantInstanceId: crop,
                date,
                recordedAt: new Date('2026-12-10T18:21:00.000Z')
              }
            )
          });

          return { inside: work(day), outside: work(laterDay) };
        };
        const { inside, outside } = onDays('2026-12-20', '2026-12-23');
        const date = { gte: '2026-12-19', lte: '2026-12-21' };

        beforeEach(async () => {
          await createAll([
            ...Object.values(inside),
            ...Object.values(outside)
          ]);
        });

        it.each<[string, CultivationLogFilter, CultivationLogEntry[]]>([
          ['a type', { type: { eq: 'treatment' } }, [inside.treatment]],
          ['a scope', { scope: { eq: 'bed' } }, [inside.watering]],
          ['one bed', { bedId: { eq: bedId } }, [inside.watering]],
          [
            'several beds',
            { bedId: { in: [bedId, treatment.bedId] } },
            [inside.treatment, inside.watering]
          ],
          ['a crop', { plantInstanceId: { eq: crop } }, [inside.treatment]]
        ])(
          'gives only the entries that meet both the days and %s',
          async (_label, filter, expected) => {
            await repository.create(
              CultivationLogEntryMother.forCrop({ userId, date: '2026-12-20' })
            );

            expect(
              await listedIds(userId, { filter: { ...filter, date } })
            ).toEqual(expected.map(({ id }) => id));
          }
        );

        it.each(['arrival', 'departure'] as const)(
          'finds the %s of a handover by its day',
          async (direction) => {
            const found = CultivationLogEntryMother.handover(direction, {
              userId,
              date: '2026-12-20'
            });
            await createAll([
              found,
              CultivationLogEntryMother.handover(direction, {
                userId,
                date: '2026-12-23'
              })
            ]);

            expect(
              await listedIds(userId, {
                filter: { type: { eq: 'handover' }, date }
              })
            ).toEqual([found.id]);
          }
        );

        const newestFirst = [inside.treatment.id, inside.watering.id];

        it.each([
          ['desc', 'later', outside.watering, newestFirst],
          ['desc', 'earlier', watering, []],
          ['asc', 'earlier', watering, newestFirst.toReversed()],
          ['asc', 'later', outside.watering, []]
        ] as const)(
          'stays in the range after a position outside it (%s, %s)',
          async (direction, _place, { position }, expected) => {
            expect(
              await listedIds(userId, {
                filter: { date },
                direction,
                after: position
              })
            ).toEqual(expected);
          }
        );
      });
    });

    describe('query plans', () => {
      const userId = randomUserId();
      const limit = 25;
      const log = oneEntryPerDay(userId, 1000);
      const deepPosition = log[500]?.position;
      const rare = { bedId: randomBedId(), crop: randomPlantInstanceId() };
      const treatments = ['2021-01-01', '2021-06-01', '2022-01-01'].map(
        (date) =>
          CultivationLogEntryMother.of(
            { type: 'treatment', scope: 'instance' },
            {
              userId,
              date,
              bedId: rare.bedId,
              plantInstanceId: rare.crop
            }
          )
      );

      const executionOf = (query: Partial<CultivationLogPageQuery>) =>
        executionOfTheOnlyFind('cultivation_log_entries', () =>
          pageOf(userId, { limit, ...query })
        );

      beforeEach(async () => {
        await storeAll([...log, ...treatments]);
      });

      it.each(['desc', 'asc'] as const)(
        'reads a deep page without filters (%s) from where it starts',
        async (direction) => {
          const { stages, totalKeysExamined, totalDocsExamined } =
            await executionOf({
              direction,
              ...(deepPosition && { after: deepPosition })
            });
          const names = stages.map(({ stage }) => stage);

          expect(stages).toContainEqual({
            stage: 'IXSCAN',
            indexName: INDEX_BY_FILTER.none
          });
          expect(names).not.toContain('SORT');
          expect(names).not.toContain('COLLSCAN');
          // The entry at the position itself is read and left out.
          expect(totalKeysExamined).toBeLessThanOrEqual(limit + 2);
          expect(totalDocsExamined).toBeLessThanOrEqual(limit + 2);
        }
      );

      it.each<[keyof typeof INDEX_BY_FILTER, string, CultivationLogFilter]>([
        ['type', 'eq', { type: { eq: 'treatment' } }],
        ['type', 'in', { type: { in: ['treatment', 'recovery'] } }],
        ['bedId', 'eq', { bedId: { eq: rare.bedId } }],
        ['bedId', 'in', { bedId: { in: [rare.bedId, randomBedId()] } }]
      ])(
        'finds the few entries by %s %s through its own index',
        async (field, _operator, filter) => {
          const { stages, totalKeysExamined, totalDocsExamined } =
            await executionOf({ filter });
          const names = stages.map(({ stage }) => stage);

          expect(stages).toContainEqual({
            stage: 'IXSCAN',
            indexName: INDEX_BY_FILTER[field]
          });
          expect(names).not.toContain('SORT');
          expect(names).not.toContain('COLLSCAN');
          expect(totalKeysExamined).toBeLessThanOrEqual(limit + 1);
          expect(totalDocsExamined).toBeLessThanOrEqual(limit + 1);
        }
      );

      describe('by a crop', () => {
        const companion = randomPlantInstanceId();
        const week = { gte: '2021-05-29', lte: '2021-06-04' };
        const setOn = (
          date: string,
          plantInstanceIds: string[]
        ): CultivationLogEntry =>
          CultivationLogEntryMother.forCrops({
            userId,
            date,
            plantInstanceIds
          });
        const sets = [
          setOn('2021-01-02', [rare.crop, ...manyCrops(19)]),
          setOn('2021-05-30', [companion, rare.crop]),
          setOn('2021-06-02', [rare.crop, companion, ...manyCrops(998)]),
          setOn('2021-06-03', [rare.crop])
        ];
        const setsOfOthers = [
          ...Array.from({ length: 60 }, (_, index) =>
            setOn(dayAfter('2021-05-01', index), manyCrops(20))
          ),
          setOn('2021-06-01', manyCrops(1000)),
          setOn('2021-12-01', manyCrops(1000))
        ];
        const seeded = [...treatments, ...sets, ...setsOfOthers];
        const byCrops = ([only = '', ...others]: string[]) => ({
          plantInstanceId:
            others.length === 0 ? { eq: only } : { in: [only, ...others] }
        });
        const inside = {
          desc: sets[2]!.position,
          asc: sets[1]!.position
        };

        beforeEach(async () => {
          await storeAll([...sets, ...setsOfOthers]);
        });

        it.each(
          cropPlanCases(
            [
              ['one crop', [rare.crop]],
              ['two crops', [rare.crop, companion]]
            ],
            inside,
            week
          )
        )(
          'reads only its entries and its sets through their indexes (%s)',
          async (_label, cropIds, { days, ...query }) => {
            const filter = {
              ...byCrops(cropIds),
              ...(days && { date: days })
            };

            const execution = await executionOf({ filter, ...query });

            expect(
              (await pageOf(userId, { filter, ...query })).entries
            ).not.toEqual([]);
            expect(
              new Set(
                execution.stages.flatMap(({ indexName }) => indexName ?? [])
              )
            ).toEqual(new Set(CROP_INDEXES));
            expectOnlyEntriesOf(cropIds, seeded, execution, 2);
          }
        );

        it('reads next to nothing for a crop without entries', async () => {
          const cropId = randomPlantInstanceId();

          expectOnlyEntriesOf(
            [cropId],
            seeded,
            await executionOf({ filter: byCrops([cropId]) }),
            2
          );
        });
      });

      it('reads a page by scope in order from the main index', async () => {
        const { stages } = await executionOf({
          filter: { scope: { eq: 'bed' } }
        });
        const names = stages.map(({ stage }) => stage);

        expect(stages).toContainEqual({
          stage: 'IXSCAN',
          indexName: INDEX_BY_FILTER.scope
        });
        expect(names).not.toContain('SORT');
        expect(names).not.toContain('COLLSCAN');
      });

      it.each<[string, CultivationLogFilter]>([
        ['one bed', { bedId: { eq: rare.bedId } }],
        ['several beds', { bedId: { in: [rare.bedId, randomBedId()] } }]
      ])(
        'keeps the index and the order for a filter by %s after a position',
        async (_label, filter) => {
          const { stages } = await executionOf({
            filter,
            ...(deepPosition && { after: deepPosition })
          });
          const names = stages.map(({ stage }) => stage);

          expect(stages).toContainEqual({
            stage: 'IXSCAN',
            indexName: INDEX_BY_FILTER.bedId
          });
          expect(names).not.toContain('SORT');
          expect(names).not.toContain('COLLSCAN');
        }
      );

      describe('of one week', () => {
        const week = { gte: '2021-05-29', lte: '2021-06-04' };
        const inTheWeek = [...log, ...treatments].filter((entry) =>
          isWithin(week, entry.date.toString())
        );
        const positionOn = (day: string): CultivationLogPosition => {
          const entry = log.find(({ date }) => date.toString() === day);
          if (!entry) throw new TypeError(`No entry on ${day}`);

          return entry.position;
        };
        const insideTheWeek = {
          desc: positionOn('2021-06-03'),
          asc: positionOn('2021-05-30')
        };

        const choices: [string, CultivationLogFilter][] = [
          ['no other filter', {}],
          ['one type', { type: { eq: 'treatment' } }],
          ['a scope', { scope: { eq: 'instance' } }],
          ['one bed', { bedId: { eq: rare.bedId } }],
          ['several beds', { bedId: { in: [rare.bedId, randomBedId()] } }],
          ['one crop', { plantInstanceId: { eq: rare.crop } }]
        ];

        it.each(
          choices.flatMap(([label, filter]) =>
            (['desc', 'asc'] as const).flatMap((direction) =>
              [undefined, insideTheWeek[direction]].map(
                (after) =>
                  [
                    label,
                    direction,
                    after ? 'after a position' : 'from its start',
                    { filter, direction, after }
                  ] as const
              )
            )
          )
        )(
          'reads no more than its entries with %s (%s, %s)',
          async (_label, _direction, _start, { filter, direction, after }) => {
            const query = {
              filter: { ...filter, date: week },
              direction,
              ...(after && { after })
            };

            const { stages, totalKeysExamined, totalDocsExamined } =
              await executionOf(query);
            const names = stages.map(({ stage }) => stage);

            expect((await pageOf(userId, query)).entries).not.toEqual([]);
            expect(names).not.toContain('SORT');
            expect(names).not.toContain('COLLSCAN');
            expect(totalKeysExamined).toBeLessThanOrEqual(inTheWeek.length + 2);
            expect(totalDocsExamined).toBeLessThanOrEqual(inTheWeek.length + 2);
          }
        );
      });
    });
  });

  describe('findPageSeenFrom by an editor', () => {
    const editorId = randomUserId();
    const owner = {
      id: randomUserId(),
      garden: randomLocationId(),
      orchard: randomLocationId(),
      private: randomLocationId()
    };
    const neighbour = { id: randomUserId(), garden: randomLocationId() };
    const reach: GardenReach = {
      ownerId: editorId,
      shared: [
        { ownerId: owner.id, locationIds: [owner.garden, owner.orchard] },
        { ownerId: neighbour.id, locationIds: [neighbour.garden] }
      ]
    };

    const moveBetween = (
      from: LocationId | undefined,
      to: LocationId | undefined,
      overrides: EntryOverrides = {}
    ): CultivationLogEntry => {
      const {
        locationId: _locationId,
        originLocationId: _originLocationId,
        ...stored
      } = CultivationLogEntryMother.betweenLocations({
        userId: owner.id,
        ...overrides
      }).toPrimitives();

      return CultivationLogEntry.fromPrimitives({
        ...stored,
        ...(to && { locationId: to }),
        ...(from && { originLocationId: from })
      });
    };

    const prickingBetween = (
      from: LocationId | undefined,
      to: LocationId | undefined,
      overrides: EntryOverrides = {}
    ): CultivationLogEntry => {
      const {
        locationId: _locationId,
        originLocationId: _originLocationId,
        ...stored
      } = CultivationLogEntryMother.prickingOut({
        userId: owner.id,
        ...overrides
      }).toPrimitives();

      return CultivationLogEntry.fromPrimitives({
        ...stored,
        ...(to && { locationId: to }),
        ...(from && { originLocationId: from })
      });
    };

    const onDay = (day: number): { date: string; recordedAt: Date } => ({
      date: `2026-11-${String(Math.ceil(day / 3)).padStart(2, '0')}`,
      recordedAt: new Date(Date.UTC(2026, 10, 20, day))
    });

    const workIn = (
      userId: string,
      locationId: string | null,
      overrides: EntryOverrides = {}
    ): CultivationLogEntry =>
      CultivationLogEntryMother.forBed({ userId, locationId, ...overrides });

    const everyRow = (): CultivationLogEntry[] => [
      workIn(editorId, null, onDay(1)),
      workIn(owner.id, owner.garden, onDay(2)),
      workIn(owner.id, owner.private, onDay(3)),
      workIn(owner.id, null, onDay(4)),
      workIn(neighbour.id, neighbour.garden, onDay(5)),
      workIn(neighbour.id, owner.garden, onDay(6)),
      moveBetween(owner.garden, owner.orchard, onDay(7)),
      moveBetween(owner.garden, owner.garden, onDay(8)),
      moveBetween(owner.private, owner.garden, onDay(9)),
      moveBetween(undefined, owner.garden, onDay(10)),
      moveBetween(owner.garden, owner.private, onDay(11)),
      moveBetween(owner.orchard, undefined, onDay(12)),
      moveBetween(owner.private, owner.private, onDay(13)),
      moveBetween(neighbour.garden, owner.private, onDay(14)),
      workIn(randomUserId(), randomLocationId(), onDay(15)),
      workIn(editorId, randomLocationId(), onDay(16))
    ];

    const idsFrom = async (
      from: GardenReach,
      query: Partial<CultivationLogPageQuery> = {}
    ): Promise<string[]> => {
      const ids: string[] = [];
      let after: CultivationLogPosition | undefined;
      do {
        const page = await pageFrom(from, {
          ...query,
          ...(after && { after })
        });
        ids.push(...page.entries.map(({ id }) => id));
        after = page.next;
      } while (after);

      return ids;
    };

    it.each<[string, GardenReach]>([
      ['own and shared places', reach],
      ['shared places alone', { shared: reach.shared }],
      ['own places alone', { ownerId: editorId, shared: [] }]
    ])(
      'gives exactly the entries that can be seen from %s, in both directions',
      async (_label, from) => {
        const entries = everyRow();
        await storeAll(entries);
        const visible = entries
          .filter((entry) => entry.seenFrom(from) !== null)
          .map(({ id }) => id as string);

        for (const limit of [1, 100]) {
          expect(await idsFrom(from, { limit, direction: 'asc' })).toEqual(
            visible
          );
          expect(await idsFrom(from, { limit, direction: 'desc' })).toEqual(
            visible.toReversed()
          );
        }
      }
    );

    it.each(DAY_RANGES)(
      'gives each entry of a range that can be seen once, page after page (%s)',
      async (_label, date) => {
        const entries = everyRow();
        await storeAll(entries);
        const expected = entries
          .filter(
            (entry) =>
              entry.seenFrom(reach) !== null &&
              isWithin(date, entry.date.toString())
          )
          .map(({ id }) => id as string);

        for (const limit of [1, 2]) {
          expect(
            await idsFrom(reach, { filter: { date }, limit, direction: 'asc' })
          ).toEqual(expected);
          expect(
            await idsFrom(reach, { filter: { date }, limit, direction: 'desc' })
          ).toEqual(expected.toReversed());
        }
      }
    );

    it('gives an empty page without a query for a reach with no place', async () => {
      await storeAll(everyRow());
      const find = jest.spyOn(Collection.prototype, 'find');

      expect(await pageFrom({ shared: [] })).toEqual({ entries: [] });
      expect(find).not.toHaveBeenCalled();

      find.mockRestore();
    });

    describe('filtered by a bed', () => {
      const departure = moveBetween(owner.garden, owner.private);
      const { fromBedId, toBedId } = departure.details as TransplantDetails;

      beforeEach(async () => {
        await storeAll([
          departure,
          workIn(owner.id, owner.garden, { bedId: randomBedId() })
        ]);
      });

      it.each<[string, CultivationLogFilter, string[]]>([
        ['the bed it left', { bedId: { eq: fromBedId } }, [departure.id]],
        [
          'the bed it left among others',
          { bedId: { in: [randomBedId(), fromBedId] } },
          [departure.id]
        ],
        ['the hidden destination', { bedId: { eq: toBedId } }, []],
        [
          'the crop',
          { plantInstanceId: { eq: departure.plantInstanceId ?? '' } },
          [departure.id]
        ]
      ])(
        'finds the departure of a crop by %s as the editor sees it',
        async (_label, filter, expected) => {
          expect(await idsFrom(reach, { filter })).toEqual(expected);
        }
      );

      it('does not find it by the bed it left for whoever also edits the destination', async () => {
        const bothSides: GardenReach = {
          shared: [
            { ownerId: owner.id, locationIds: [owner.garden, owner.private] }
          ]
        };

        expect(
          await idsFrom(bothSides, { filter: { bedId: { eq: fromBedId } } })
        ).toEqual([]);
        expect(
          await idsFrom(bothSides, { filter: { bedId: { eq: toBedId } } })
        ).toEqual([departure.id]);
      });

      it.each([
        ['holds', '2026-12-09', '2026-12-10', [departure.id]],
        ['does not hold', '2026-12-11', '2026-12-12', []]
      ])(
        'finds the departure by the bed it left only in a range that %s its day',
        async (_label, gte, lte, expected) => {
          expect(
            await idsFrom(reach, {
              filter: { bedId: { eq: fromBedId }, date: { gte, lte } }
            })
          ).toEqual(expected);
        }
      );

      it('finds it by its destination for the owner', async () => {
        expect(
          await listedIds(owner.id, { filter: { bedId: { eq: toBedId } } })
        ).toEqual([departure.id]);
      });
    });

    describe('filtered by a crop', () => {
      const [crop, companion] = [
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ];
      const setIn = (
        userId: string,
        locationId: string | null,
        day: number
      ): CultivationLogEntry =>
        CultivationLogEntryMother.forCrops({
          userId,
          locationId,
          plantInstanceIds: [companion, crop],
          ...onDay(day)
        });
      const cropIn = (locationId: string, day: number): CultivationLogEntry =>
        CultivationLogEntryMother.forCrop({
          userId: owner.id,
          locationId,
          plantInstanceId: crop,
          ...onDay(day)
        });
      const prickedOut = prickingBetween(owner.garden, owner.private, {
        plantInstanceIds: [companion, crop],
        ...onDay(6)
      });
      const moved = moveBetween(owner.garden, owner.private, {
        plantInstanceId: crop,
        ...onDay(7)
      });
      const closedPricking = prickingBetween(owner.private, owner.private, {
        plantInstanceIds: [companion, crop],
        ...onDay(10)
      });
      const visible = [
        setIn(editorId, null, 1),
        setIn(owner.id, owner.garden, 2),
        cropIn(owner.garden, 3),
        setIn(owner.id, owner.orchard, 4),
        setIn(neighbour.id, neighbour.garden, 5),
        prickedOut,
        moved
      ];

      beforeEach(async () => {
        await storeAll([
          ...visible,
          setIn(owner.id, owner.private, 8),
          cropIn(owner.private, 9),
          closedPricking,
          setIn(randomUserId(), randomLocationId(), 11),
          workIn(owner.id, owner.garden, onDay(12)),
          CultivationLogEntryMother.forCrops({
            userId: owner.id,
            locationId: owner.garden,
            ...onDay(13)
          })
        ]);
      });

      it.each([
        ['one crop', { eq: crop }, () => visible.map(({ id }) => id as string)],
        [
          'the other crop of the pricking out',
          { eq: companion },
          () =>
            [
              visible[0]!,
              visible[1]!,
              visible[3]!,
              visible[4]!,
              prickedOut
            ].map(({ id }) => id as string)
        ],
        [
          'two crops of the sets',
          { in: [crop, companion] },
          () => visible.map(({ id }) => id as string)
        ]
      ])(
        'gives once the sets, the entries and the departure that can be seen of %s',
        async (_label, plantInstanceId, expectedIds) => {
          const expected = expectedIds();
          const filter = {
            plantInstanceId,
            date: { gte: '2026-11-01', lte: '2026-11-03' }
          };

          for (const limit of [1, 2]) {
            expect(
              await idsFrom(reach, { filter, limit, direction: 'asc' })
            ).toEqual(expected);
            expect(
              await idsFrom(reach, { filter, limit, direction: 'desc' })
            ).toEqual(expected.toReversed());
          }
        }
      );

      it('gives once a transplant of a set by any of its crops, to its owner and as a departure', async () => {
        const plantInstanceIds = Array.from({ length: 3 }, () =>
          randomPlantInstanceId()
        );
        const movedTogether = moveBetween(owner.garden, owner.private, {
          plantInstanceIds,
          ...onDay(7)
        });
        await storeAll([movedTogether]);

        for (const eq of plantInstanceIds) {
          for (const seenFrom of [reach, { ownerId: owner.id, shared: [] }]) {
            expect(
              await idsFrom(seenFrom, { filter: { plantInstanceId: { eq } } })
            ).toEqual([movedTogether.id]);
          }
        }
        expect(
          await idsFrom(reach, {
            filter: { plantInstanceId: { eq: randomPlantInstanceId() } }
          })
        ).toEqual([]);
      });

      it('finds nothing for a range outside the days of the crops', async () => {
        expect(
          await idsFrom(reach, {
            filter: {
              plantInstanceId: { eq: crop },
              date: { gte: '2026-11-04', lte: '2026-11-05' }
            }
          })
        ).toEqual([]);
      });
    });

    describe('query plans', () => {
      const log = Array.from({ length: 900 }, (_, index) => {
        const date = CalendarDate.parse('2024-01-01', 'date')
          .addDays(index)
          .toString();
        const place = [
          { userId: editorId, locationId: null },
          { userId: owner.id, locationId: owner.garden },
          { userId: neighbour.id, locationId: neighbour.garden }
        ][index % 3];

        return CultivationLogEntryMother.forBed({ ...place, date });
      });
      const deepPosition = log[450]?.position;

      it.each([
        ['desc', undefined],
        ['asc', undefined],
        ['desc', deepPosition],
        ['asc', deepPosition]
      ] as const)(
        'merges the places in order from their indexes (%s, after %j)',
        async (direction, after) => {
          await storeAll([
            ...log,
            moveBetween(owner.garden, owner.private, { date: '2024-02-01' })
          ]);

          const { stages, totalDocsExamined } = await executionOfTheOnlyFind(
            'cultivation_log_entries',
            () =>
              pageFrom(reach, { limit: 25, direction, ...(after && { after }) })
          );
          const names = stages.map(({ stage }) => stage);

          expect(names).toContain('SORT_MERGE');
          expect(names).not.toContain('SORT');
          expect(names).not.toContain('COLLSCAN');
          expect(totalDocsExamined).toBeLessThanOrEqual(60);
        }
      );

      describe('by a crop', () => {
        const [crop, companion] = [
          randomPlantInstanceId(),
          randomPlantInstanceId()
        ];
        const week = { gte: '2025-03-20', lte: '2025-03-26' };
        const setIn = (
          locationId: string,
          date: string,
          plantInstanceIds: string[]
        ): CultivationLogEntry =>
          CultivationLogEntryMother.forCrops({
            userId: owner.id,
            locationId,
            date,
            plantInstanceIds
          });
        const sets = [
          setIn(owner.garden, '2025-03-01', [crop, ...manyCrops(19)]),
          setIn(owner.garden, '2025-03-21', [crop, companion]),
          setIn(owner.orchard, '2025-03-23', [companion, crop]),
          setIn(owner.garden, '2025-03-25', [crop, ...manyCrops(999)])
        ];
        const pruning = CultivationLogEntryMother.forCrop({
          userId: owner.id,
          locationId: owner.garden,
          plantInstanceId: crop,
          date: '2025-03-22'
        });
        const setsOfOthers = [
          ...Array.from({ length: 60 }, (_, index) =>
            setIn(
              owner.garden,
              CalendarDate.parse('2025-03-01', 'date')
                .addDays(index)
                .toString(),
              manyCrops(20)
            )
          ),
          setIn(owner.orchard, '2025-03-24', manyCrops(1000))
        ];
        const seeded = [...sets, pruning, ...setsOfOthers];
        const editorOfTwo: GardenReach = {
          shared: [
            { ownerId: owner.id, locationIds: [owner.garden, owner.orchard] }
          ]
        };
        // Per location: its entries of the crop, its sets and its departures.
        const branches = 6;

        beforeEach(async () => {
          await storeAll([...log, ...seeded]);
        });

        it.each(
          cropPlanCases(
            [
              ['one crop', [crop]],
              ['two crops', [crop, companion]]
            ],
            { desc: sets[2]!.position, asc: sets[1]!.position },
            week
          )
        )(
          'reads only its entries and its sets in two shared locations (%s)',
          async (_label, cropIds, { days, ...query }) => {
            const page = {
              filter: {
                plantInstanceId: { in: cropIds },
                ...(days && { date: days })
              },
              limit: 25,
              ...query
            };

            const execution = await executionOfTheOnlyFind(
              'cultivation_log_entries',
              () => pageFrom(editorOfTwo, page)
            );

            expect((await pageFrom(editorOfTwo, page)).entries).not.toEqual([]);
            expectOnlyEntriesOf(cropIds, seeded, execution, branches);
          }
        );

        it('reads departures by crop of a set through indexes alone when seeing only origin location', async () => {
          const departingCrop = randomPlantInstanceId();
          const departureSet = CultivationLogEntry.fromPrimitives({
            ...CultivationLogEntryMother.prickingOut({
              userId: owner.id,
              originLocationId: owner.garden,
              locationId: owner.private,
              plantInstanceIds: [departingCrop, ...manyCrops(5)],
              date: '2025-03-24'
            }).toPrimitives()
          });
          await storeAll([departureSet]);

          const editorOfOrigin: GardenReach = {
            shared: [{ ownerId: owner.id, locationIds: [owner.garden] }]
          };
          const page = {
            filter: { plantInstanceId: { in: [departingCrop] } },
            limit: 25,
            direction: 'desc' as const
          };

          const execution = await executionOfTheOnlyFind(
            'cultivation_log_entries',
            () => pageFrom(editorOfOrigin, page)
          );

          const found = await pageFrom(editorOfOrigin, page);
          expect(found.entries.map(({ id }) => id)).toContain(departureSet.id);
          expect(execution.stages.map(({ stage }) => stage)).not.toContain(
            'COLLSCAN'
          );
          expect(execution.stages.map(({ stage }) => stage)).not.toContain(
            'SORT'
          );
          expectOnlyEntriesOf([departingCrop], [departureSet], execution, 4);
        });
      });

      describe('of one week', () => {
        const week = { gte: '2025-03-20', lte: '2025-03-26' };
        const bedId = randomBedId();
        const workInTheBed = ['2025-03-21', '2025-03-23', '2025-03-25'].map(
          (date) => workIn(owner.id, owner.garden, { bedId, date })
        );
        const departure = moveBetween(owner.garden, owner.private, {
          date: '2025-03-22'
        });
        const seeded = [...log, ...workInTheBed, departure];
        const inTheWeek = seeded.filter((entry) =>
          isWithin(week, entry.date.toString())
        );
        const branchCount =
          1 + 2 * reach.shared.flatMap(({ locationIds }) => locationIds).length;
        const inside = workInTheBed[1]?.position;

        beforeEach(async () => {
          await storeAll([
            ...seeded,
            workIn(owner.id, owner.private, { date: '2025-03-23' })
          ]);
        });

        it.each<
          [
            string,
            CultivationLogFilter,
            'desc' | 'asc',
            CultivationLogPosition | undefined
          ]
        >([
          ['all the work', {}, 'desc', undefined],
          ['all the work', {}, 'asc', undefined],
          ['all the work', {}, 'desc', inside],
          ['all the work', {}, 'asc', inside],
          ['one bed', { bedId: { eq: bedId } }, 'desc', undefined],
          ['one bed', { bedId: { eq: bedId } }, 'asc', undefined],
          ['one bed', { bedId: { eq: bedId } }, 'desc', inside],
          ['one bed', { bedId: { eq: bedId } }, 'asc', inside]
        ])(
          'reads no more than the entries that can be opened for %s (%j, %s, after %j)',
          async (_label, filter, direction, after) => {
            const query = {
              filter: { ...filter, date: week },
              limit: 25,
              direction,
              ...(after && { after })
            };

            const { stages, totalKeysExamined, totalDocsExamined } =
              await executionOfTheOnlyFind('cultivation_log_entries', () =>
                pageFrom(reach, query)
              );
            const names = stages.map(({ stage }) => stage);
            const most = inTheWeek.length + 2 * branchCount;

            expect((await pageFrom(reach, query)).entries).not.toEqual([]);
            expect(names).not.toContain('SORT');
            expect(names).not.toContain('COLLSCAN');
            expect(totalKeysExamined).toBeLessThanOrEqual(most);
            expect(totalDocsExamined).toBeLessThanOrEqual(most);
          }
        );
      });
    });
  });

  describe('findOfAnyOwnerById', () => {
    it('gives the entry whoever owns it, and nothing for an unknown id', async () => {
      const entry = CultivationLogEntryMother.forBed();
      await repository.create(entry);

      expect(
        (await repository.findOfAnyOwnerById(entry.id))?.toPrimitives()
      ).toEqual(entry.toPrimitives());
      expect(await repository.findOfAnyOwnerById(LATEST_ID)).toBeNull();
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

  describe('sowings', () => {
    const userId = randomUserId();
    const [bedId, otherBedId] = [randomBedId(), randomBedId()];
    const sowing = (overrides: EntryOverrides = {}): CultivationLogEntry =>
      CultivationLogEntryMother.sowing({
        userId,
        bedId,
        date: FIRST_DAY,
        ...overrides
      });

    const planting = (overrides: EntryOverrides = {}): CultivationLogEntry =>
      CultivationLogEntryMother.seedlingPlanting({
        userId,
        bedId,
        date: FIRST_DAY,
        ...overrides
      });

    it('reads in one query those of the owner in the beds and on the days, with the plantings', async () => {
      const wanted = [
        planting(),
        planting({ bedId: otherBedId, date: LAST_DAY }),
        sowing(),
        sowing({ date: LAST_DAY }),
        sowing({ bedId: otherBedId })
      ];
      await createAll([
        ...wanted,
        sowing({ date: '2026-11-04' }),
        sowing({ bedId: randomBedId() }),
        sowing({ userId: randomUserId() }),
        planting({ date: '2026-11-04' }),
        planting({ bedId: randomBedId() }),
        planting({ userId: randomUserId() }),
        CultivationLogEntryMother.forCrops({ userId, bedId, date: FIRST_DAY }),
        ...(['thinning', 'transplant', 'prickingOut'] as const).map((type) =>
          CultivationLogEntryMother.of(
            { type, scope: 'crops' },
            { userId, bedId, date: FIRST_DAY }
          )
        )
      ]);
      const find = jest.spyOn(Collection.prototype, 'find');

      try {
        const found = await repository.findCropStarts({
          userId,
          bedIds: [bedId, otherBedId],
          days: [FIRST_DAY, LAST_DAY]
        });

        expect(find).toHaveBeenCalledTimes(1);
        expect(
          found.map(({ id }) => id).toSorted((a, b) => a.localeCompare(b))
        ).toEqual(
          wanted.map(({ id }) => id).toSorted((a, b) => a.localeCompare(b))
        );
      } finally {
        find.mockRestore();
      }
    });

    it('reads through an index, never COLLSCAN, bounded by the requested beds and days', async () => {
      const wanted = [
        sowing(),
        sowing({ date: LAST_DAY }),
        sowing({ bedId: otherBedId })
      ];
      const otherBeds = Array.from({ length: 20 }, () => randomBedId());
      const otherKinds: CultivationLogType[] = [
        'watering',
        'fertilization',
        'pruning',
        'harvest',
        'treatment',
        'transplant',
        'weeding',
        'mulching',
        'staking',
        'soilPreparation',
        'thinning',
        'prickingOut'
      ];
      const seededOthers = [
        ...Array.from({ length: 50 }, () =>
          CultivationLogEntryMother.sowing({
            userId: randomUserId(),
            bedId,
            date: FIRST_DAY
          })
        ),
        ...otherBeds.map((otherId) => sowing({ bedId: otherId })),
        sowing({ date: '2026-11-01' }),
        sowing({ date: '2026-11-04' }),
        sowing({ date: '2026-11-06' }),
        ...otherKinds.map((type) => {
          const scope = scopeForType(type);
          return CultivationLogEntryMother.of(
            { type, scope },
            { userId, bedId, date: FIRST_DAY }
          );
        })
      ];
      await createAll([...wanted, ...seededOthers]);

      const { stages, totalDocsExamined } = await executionOfTheOnlyFind(
        'cultivation_log_entries',
        () =>
          repository.findCropStarts({
            userId,
            bedIds: [bedId, otherBedId],
            days: [FIRST_DAY, LAST_DAY]
          })
      );
      const names = stages.map(({ stage }) => stage);

      expect(names).toContain('IXSCAN');
      expect(names).not.toContain('COLLSCAN');
      expect(totalDocsExamined).toBeLessThanOrEqual(
        wanted.length + otherKinds.length + 5
      );
    });

    it('creates, changes and deletes, and stores the new version', async () => {
      const [first, second, created] = [
        sowing(),
        sowing({ version: 4 }),
        sowing()
      ];
      const deleted = sowing();
      await createAll([first, second, deleted]);
      const changed = [first, second].map((entry) =>
        entry.withCrops(entry.cropsSnapshot.slice(1))
      );

      await repository.writeCropStarts({
        created: [created],
        changed,
        deleted: [deleted]
      });

      const stored = await repository.findAllOwnedBy(userId);
      const byId = (entries: readonly CultivationLogEntry[]) =>
        new Map(entries.map((entry) => [entry.id, entry.toPrimitives()]));
      expect(byId(stored)).toEqual(byId([created, ...changed]));
      expect(changed.map(({ version }) => version)).toEqual([1, 5]);
    });

    it.each(['changed', 'deleted'] as const)(
      'fails when an entry to be %s is no longer the one that was read',
      async (operation) => {
        const read = sowing();
        const newer = read.withCrops(read.cropsSnapshot.slice(1));
        await repository.create(newer);

        await expect(
          repository.writeCropStarts({
            created: [],
            changed: [],
            deleted: [],
            [operation]: [operation === 'changed' ? newer : read]
          })
        ).rejects.toBeInstanceOf(DomainConflictException);

        expect((await repository.findAllOwnedBy(userId))[0]?.version).toBe(1);
      }
    );

    it('writes nothing without changes', async () => {
      await repository.writeCropStarts({
        created: [],
        changed: [],
        deleted: []
      });

      expect(await repository.findAllOwnedBy(userId)).toEqual([]);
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

  describe('historical snapshots and backfill migration', () => {
    it('persists and restores historical snapshot fields for beds and crops', async () => {
      const entry = CultivationLogEntryMother.forCrop({
        bedName: 'Bancal Tomateras',
        locationId: '00000000-0000-7000-8000-000000000010',
        cropsSnapshot: [
          {
            plantInstanceId: randomPlantInstanceId(),
            plantId: randomPlantId()
          }
        ]
      });

      await repository.create(entry);
      const loaded = await repository.findOwnedById(entry.id, entry.userId);

      expect(loaded?.bedName).toBe('Bancal Tomateras');
      expect(loaded?.locationId).toBe('00000000-0000-7000-8000-000000000010');
      expect(loaded?.cropsSnapshot).toEqual(entry.cropsSnapshot);
    });

    it('tolerates legacy entries lacking snapshot fields', async () => {
      const entry = CultivationLogEntryMother.withoutOptionalFields();
      await repository.create(entry);
      const loaded = await repository.findOwnedById(entry.id, entry.userId);

      expect(loaded?.bedName).toBeNull();
      expect(loaded?.locationId).toBeNull();
      expect(loaded?.cropsSnapshot).toEqual([]);
    });

    it('backfills snapshots from existing beds and crops into legacy entries', async () => {
      const bedId = randomBedId();
      const plantInstanceId = randomPlantInstanceId();
      const plantId = randomPlantId();
      const locationId = '00000000-0000-7000-8000-000000000020';

      await db
        .collection<{
          _id?: string | Binary;
          name: { value: string };
          locationId: string;
        }>('beds')
        .insertOne({
          _id: toMongoId(bedId),
          name: { value: 'Bancal Antiguo' },
          locationId
        });
      await db
        .collection<{ _id?: string | Binary; plantId: string }>(
          'plant_instances'
        )
        .insertOne({
          _id: toMongoId(plantInstanceId),
          plantId
        });

      const entry = CultivationLogEntryMother.forCrop({
        bedId,
        plantInstanceId
      });
      await repository.create(entry);

      await db
        .collection<MongoCultivationLogEntryDocument>('cultivation_log_entries')
        .updateOne(
          { _id: toMongoId(entry.id) },
          { $unset: { bedName: '', locationId: '', cropsSnapshot: '' } }
        );

      await backfillSnapshots(db);

      const loaded = await repository.findOwnedById(entry.id, entry.userId);

      expect(loaded?.bedName).toBe('Bancal Antiguo');
      expect(loaded?.locationId).toBe(locationId);
      expect(loaded?.cropsSnapshot).toEqual([
        {
          plantInstanceId,
          plantId
        }
      ]);
    });
  });
});
