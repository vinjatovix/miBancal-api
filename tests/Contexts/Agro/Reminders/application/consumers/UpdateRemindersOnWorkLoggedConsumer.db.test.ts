import { v7 as uuidv7 } from 'uuid';

import { up as createProcessedEventsCollection } from '../../../../../../migrations/scripts/20261116120000-create-processed-events-collection.js';
import { createBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoBedRepository } from '../../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { bedDomainMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { bedPersistenceMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedPersistenceMapper.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import {
  type CultivationLogType,
  REPORTABLE_LOG_TYPES
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { cultivationLogEntryPersistenceMapper } from '../../../../../../src/Contexts/Agro/CultivationLogs/mappers/cultivationLogEntryPersistenceMapper.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { MongoPlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import { plantInstancePersistenceMapper } from '../../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import type { PlantRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import { PlantQueryMapper } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantLikesCounterRepository } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantLikesCounterRepository.js';
import { MongoPlantRepository } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import { plantPersistenceMapper } from '../../../../../../src/Contexts/Agro/Plants/mappers/plantPersistenceMapper.js';
import { DismissRemindersOnBedDeletedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedDeletedConsumer.js';
import { DismissRemindersOnBedEmptiedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedEmptiedConsumer.js';
import { DismissRemindersOnCropRemovedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import { UpdateRemindersOnWorkLoggedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/UpdateRemindersOnWorkLoggedConsumer.js';
import { LoggedWorkLedger } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import { LoggedWorkReader } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import { LoggedWorkSettlement } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkSettlement.js';
import { NextWateringPlanner } from '../../../../../../src/Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { REMINDER_TYPES } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { MongoReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import { reminderPersistenceMapper } from '../../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { MongoAuthRepository } from '../../../../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import { EraseDueAccounts } from '../../../../../../src/Contexts/PersonalData/application/index.js';
import {
  MongoAuthorEraser,
  MongoOwnedRecordsEraser
} from '../../../../../../src/Contexts/PersonalData/infrastructure/index.js';
import type {
  DomainEventConsumer,
  KafkaDomainEventEnvelope
} from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import { DomainConcurrentModificationException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { DomainEvent } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { MongoProcessedEventsRepository } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import { MongoUnitOfWork } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoUnitOfWork.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { UserMother } from '../../../../Auth/domain/mothers/UserMother.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { storedSharedGarden } from '../../../LocationSharing/fixtures/storedSharedGarden.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { PlantKnowledgeBuilder } from '../../../Plants/domain/mothers/PlantKnowledgeBuilder.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const CONSUMER_NAME = 'work-logged-reminder-update';
const WEDNESDAY = '2026-12-09';
const SATURDAY = '2026-12-12';
const WEEK_AFTER_SATURDAY = '2026-12-19';
const RECORDED_AT = new Date('2026-12-12T18:20:00.000Z');
const A_MINUTE_LATER = new Date('2026-12-12T18:21:00.000Z');
const NOW = new Date('2026-12-12T18:20:30.000Z');
const FIFTEEN_DAYS_LATER = new Date('2026-12-27T18:20:30.000Z');
const SESSION_LIFETIME_MS = 2 * 60 * 60 * 1000;
const ROUNDS = 8;

class ForcedFailure extends Error {}

const silentLogger: AppLogger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
};

type Signal = { raise: () => void; raised: Promise<void> };

const signal = (): Signal => {
  let raise = (): void => undefined;
  const raised = new Promise<void>((resolve) => {
    raise = resolve;
  });

  return { raise, raised };
};

type Garden = { bed: Bed; crop: PlantInstance };

describe('UpdateRemindersOnWorkLoggedConsumer on MongoDB', () => {
  let context: DbTestContext;
  let now: Date;
  let bedRepository: BedRepository;
  let cultivationLogEntryRepository: MongoCultivationLogEntryRepository;
  let plantInstanceRepository: MongoPlantInstanceRepository;
  let plantRepository: PlantRepository;
  let reminderRepository: MongoReminderRepository;
  let processedEventsRepository: MongoProcessedEventsRepository;
  let workLogged: UpdateRemindersOnWorkLoggedConsumer;
  let bedDeleted: DismissRemindersOnBedDeletedConsumer;
  let cropRemoved: DomainEventConsumer[];

  beforeAll(async () => {
    context = await createDbTestContext(gardenAccessComponents());
    const { db, client } = context;
    const clock = () => now;
    bedRepository = new MongoBedRepository({ db, bedPersistenceMapper });
    cultivationLogEntryRepository = new MongoCultivationLogEntryRepository({
      db,
      cultivationLogEntryPersistenceMapper
    });
    plantInstanceRepository = new MongoPlantInstanceRepository({
      db,
      plantInstancePersistenceMapper
    });
    plantRepository = new MongoPlantRepository({
      db,
      plantPersistenceMapper,
      plantQueryMapper: new PlantQueryMapper()
    });
    reminderRepository = new MongoReminderRepository({
      db,
      reminderPersistenceMapper
    });
    processedEventsRepository = new MongoProcessedEventsRepository({ db });

    const shared = {
      bedRepository,
      plantInstanceRepository,
      reminderRepository,
      processedEventsRepository,
      unitOfWork: new MongoUnitOfWork({
        DBClient: client,
        logger: silentLogger
      }),
      logger: silentLogger,
      clock
    };
    const loggedWorkLedger = new LoggedWorkLedger(shared);
    workLogged = new UpdateRemindersOnWorkLoggedConsumer({
      ...shared,
      cultivationLogEntryRepository,
      loggedWorkReader: new LoggedWorkReader(shared),
      loggedWorkLedger,
      loggedWorkSettlement: new LoggedWorkSettlement({
        loggedWorkLedger,
        nextWateringPlanner: new NextWateringPlanner({
          ...shared,
          plantRepository,
          loggedWorkLedger
        })
      })
    });
    bedDeleted = new DismissRemindersOnBedDeletedConsumer(shared);
    cropRemoved = [
      new DismissRemindersOnCropRemovedConsumer(shared),
      new DismissRemindersOnBedEmptiedConsumer(shared)
    ];
  });

  beforeEach(async () => {
    now = NOW;
    await context.reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await context.close();
  });

  const storedGarden = async (
    userId = UserMother.active().id,
    locationId?: string
  ) => {
    const plant = PlantFactory.create({
      knowledge: PlantKnowledgeBuilder.wateredAs('weekly')
    });
    const bed = BedFactory.create({
      userId,
      ...(locationId !== undefined && { locationId })
    });
    const crop = PlantInstanceMother.create({
      userId,
      bedId: bed.id,
      plantId: plant.id
    });
    await plantRepository.save(plant);
    await bedRepository.save(bed);
    await plantInstanceRepository.save(crop);

    return { bed, crop } satisfies Garden;
  };

  const storedReminder = async (
    { bed }: Garden,
    overrides: Parameters<typeof ReminderMother.forBed>[1] = {}
  ): Promise<Reminder> => {
    const reminder = ReminderMother.forBed(bed.id, {
      userId: bed.userId,
      ...overrides
    });
    await reminderRepository.create(reminder);

    return reminder;
  };

  const recorded = async (
    { bed }: Garden,
    overrides: Parameters<typeof CultivationLogEntryMother.forBed>[0] = {}
  ): Promise<CultivationLogEntry> => {
    const entry = CultivationLogEntryMother.forBed({
      userId: bed.userId,
      bedId: bed.id,
      recordedAt: RECORDED_AT,
      ...overrides
    });
    await cultivationLogEntryRepository.create(entry);

    return entry;
  };

  const announced = (entry: CultivationLogEntry): KafkaDomainEventEnvelope => ({
    eventId: uuidv7(),
    eventName: 'cultivation-log-entry.recorded',
    aggregateId: entry.id,
    occurredAt: entry.recordedAt.toISOString(),
    payload: { ownerId: entry.userId }
  });

  const envelopeOf = (event: DomainEvent): KafkaDomainEventEnvelope => ({
    eventId: event.eventId,
    eventName: event.eventName,
    aggregateId: event.aggregateId,
    occurredAt: event.occurredAt.toISOString(),
    payload: event.payload as KafkaDomainEventEnvelope['payload']
  });

  /** The worker sends a concurrent modification to the retry topics. */
  const handled = async (
    consumer: DomainEventConsumer,
    envelope: KafkaDomainEventEnvelope
  ): Promise<void> => {
    try {
      await consumer.handle(envelope);
    } catch (error: unknown) {
      if (!(error instanceof DomainConcurrentModificationException)) {
        throw error;
      }
      await handled(consumer, envelope);
    }
  };

  const reactTo = (entry: CultivationLogEntry): Promise<void> =>
    handled(workLogged, announced(entry));

  const pendingDays = async ({ bed }: Garden): Promise<string[]> =>
    (await reminderRepository.findPendingForBed(bed.userId, bed.id))
      .map(({ scheduledDate }) => scheduledDate.toString())
      .sort((left, right) => left.localeCompare(right));

  const statusOf = async ({ id }: Reminder): Promise<string | undefined> =>
    (await reminderRepository.findOfAnyOwnerById(id))?.status;

  /** Stops the reaction after it read the reminders, and lets `change` commit. */
  const reactWhile = async (
    entry: CultivationLogEntry,
    change: () => Promise<unknown>
  ): Promise<void> => {
    const read = reminderRepository.findPendingForBed.bind(reminderRepository);
    const reached = signal();
    const resumed = signal();
    jest
      .spyOn(reminderRepository, 'findPendingForBed')
      .mockImplementationOnce(async (userId, bedId) => {
        const found = await read(userId, bedId);
        reached.raise();
        await resumed.raised;
        return found;
      });
    const reaction = reactTo(entry);

    try {
      await reached.raised;
      await change();
    } finally {
      resumed.raise();
    }
    await reaction;
  };

  const deleteBed = async ({ bed }: Garden): Promise<void> => {
    const current = bedDomainMapper.toPrimitives(bed);
    bed.markAsDeleted('gardener', NOW);
    await bedRepository.updateWithDiff(
      current,
      bedDomainMapper.toPrimitives(bed)
    );
    for (const event of bed.pullDomainEvents()) {
      await handled(bedDeleted, envelopeOf(event));
    }
  };

  const removeCrop = async ({ crop }: Garden): Promise<void> => {
    const current = crop.toPrimitives();
    crop.markAsRemoved({ reason: CropEndReason.DEAD }, 'gardener', now);
    await plantInstanceRepository.updateWithDiff(current, crop.toPrimitives());
    for (const event of crop.pullDomainEvents()) {
      for (const consumer of cropRemoved) {
        await handled(consumer, envelopeOf(event));
      }
    }
  };

  describe('two waterings of different days', () => {
    it.each([
      ['in order', [WEDNESDAY, SATURDAY]],
      ['in reverse order', [SATURDAY, WEDNESDAY]]
    ])(
      'recorded before any reaction give one next watering, handled %s',
      async (_case, days) => {
        const garden = await storedGarden();
        await storedReminder(garden);
        const entries = [];
        for (const date of days) entries.push(await recorded(garden, { date }));

        for (const entry of entries) await reactTo(entry);

        expect(await pendingDays(garden)).toEqual([WEEK_AFTER_SATURDAY]);
      }
    );

    it('keep the next watering of the later one when the earlier one is logged afterwards', async () => {
      const garden = await storedGarden();
      await storedReminder(garden);
      await reactTo(await recorded(garden, { date: SATURDAY }));
      const [next] = await reminderRepository.findPendingForBed(
        garden.bed.userId,
        garden.bed.id
      );

      await reactTo(
        await recorded(garden, { date: WEDNESDAY, recordedAt: A_MINUTE_LATER })
      );

      const pending = await reminderRepository.findPendingForBed(
        garden.bed.userId,
        garden.bed.id
      );
      expect(pending.map((reminder) => reminder.toPrimitives())).toEqual([
        next?.toPrimitives()
      ]);
    });

    it('plan nothing from the earlier one once the claim of the later one has expired', async () => {
      await createProcessedEventsCollection(context.db);
      const garden = await storedGarden();
      await reactTo(await recorded(garden, { date: SATURDAY }));
      await context.db.collection('processed_events').deleteMany({});
      now = FIFTEEN_DAYS_LATER;
      const overdue = await storedReminder(garden);

      await reactTo(
        await recorded(garden, {
          date: WEDNESDAY,
          recordedAt: FIFTEEN_DAYS_LATER
        })
      );

      expect(await statusOf(overdue)).toBe('completed');
      expect(await pendingDays(garden)).toEqual([]);
    });
  });

  describe('reactions that run at once', () => {
    it('leave one next watering for two waterings of one bed', async () => {
      for (let round = 0; round < ROUNDS; round++) {
        const garden = await storedGarden();
        await storedReminder(garden);
        const entries = [
          await recorded(garden, { date: WEDNESDAY }),
          await recorded(garden, { date: SATURDAY })
        ];

        await Promise.all(entries.map(reactTo));

        expect(await pendingDays(garden)).toEqual([WEEK_AFTER_SATURDAY]);
      }
    });

    it('complete at most one future reminder for two entries of one day, and drop neither', async () => {
      for (let round = 0; round < ROUNDS; round++) {
        const garden = await storedGarden();
        const { bed } = garden;
        for (const scheduledDate of ['2026-12-14', '2026-12-16']) {
          await storedReminder(garden, { type: 'pruning', scheduledDate });
        }
        const envelopes = [];
        for (const _entry of ['first', 'second']) {
          const entry = CultivationLogEntryMother.of(
            { type: 'pruning', scope: 'bed' },
            {
              userId: bed.userId,
              bedId: bed.id,
              date: SATURDAY,
              recordedAt: RECORDED_AT
            },
            'minimum'
          );
          await cultivationLogEntryRepository.create(entry);
          envelopes.push(announced(entry));
        }

        await Promise.all(
          envelopes.map((envelope) => handled(workLogged, envelope))
        );

        expect(await pendingDays(garden)).toEqual(['2026-12-16']);
        for (const { eventId } of envelopes) {
          expect(
            await processedEventsRepository.has(CONSUMER_NAME, eventId)
          ).toBe(true);
        }
      }
    });
  });

  it('leaves a future reminder pending when the entry of the day is deleted and recorded again', async () => {
    const garden = await storedGarden();
    const due = await storedReminder(garden, { type: 'fertilization' });
    const next = await storedReminder(garden, {
      type: 'fertilization',
      scheduledDate: '2026-12-16'
    });
    const fertilization = (recordedAt: Date): CultivationLogEntry =>
      CultivationLogEntryMother.of(
        { type: 'fertilization', scope: 'bed' },
        {
          userId: garden.bed.userId,
          bedId: garden.bed.id,
          date: SATURDAY,
          recordedAt
        },
        'minimum'
      );
    const wrong = fertilization(RECORDED_AT);
    await cultivationLogEntryRepository.create(wrong);
    await reactTo(wrong);
    await cultivationLogEntryRepository.deleteOwned(wrong.id, wrong.userId);
    const corrected = fertilization(A_MINUTE_LATER);
    await cultivationLogEntryRepository.create(corrected);

    await reactTo(corrected);

    expect(await statusOf(due)).toBe('completed');
    expect(await statusOf(next)).toBe('pending');
  });

  describe('a change of the gardener while the system reacts', () => {
    const update = async (
      reminder: Reminder,
      change: (current: Reminder) => void
    ): Promise<void> => {
      const current = reminder.toPrimitives();
      change(reminder);
      await reminderRepository.updateWithDiff(current, reminder.toPrimitives());
    };

    it('is kept when it closes the reminder, and nothing is planned', async () => {
      const garden = await storedGarden();
      const reminder = await storedReminder(garden);
      const entry = await recorded(garden, { date: SATURDAY });

      await reactWhile(entry, () =>
        update(reminder, (current) => {
          current.dismiss(undefined, 'gardener', NOW);
        })
      );

      const stored = await reminderRepository.findOfAnyOwnerById(reminder.id);
      expect(stored?.toPrimitives()).toEqual({
        ...reminder.toPrimitives(),
        version: 1
      });
      expect(await pendingDays(garden)).toEqual([]);
    });

    it('is kept when the reminder is still pending, and the reminder is then completed', async () => {
      const garden = await storedGarden();
      const reminder = await storedReminder(garden);
      const entry = await recorded(garden, { date: SATURDAY });

      await reactWhile(entry, async () => {
        await context.db.collection('reminders').updateOne(
          {
            userId: reminderPersistenceMapper.toMongoDocument(reminder).userId
          },
          { $set: { notes: 'north side' }, $inc: { version: 1 } }
        );
      });

      const stored = await reminderRepository.findOfAnyOwnerById(reminder.id);
      expect(stored?.toPrimitives()).toMatchObject({
        notes: 'north side',
        status: 'completed',
        version: 2
      });
      expect(await pendingDays(garden)).toEqual([WEEK_AFTER_SATURDAY]);
    });
  });

  it('leaves nothing behind when it fails after its first write', async () => {
    const garden = await storedGarden();
    const reminder = await storedReminder(garden);
    const entry = await recorded(garden, { date: SATURDAY });
    jest
      .spyOn(reminderRepository, 'create')
      .mockRejectedValueOnce(new ForcedFailure());

    await expect(reactTo(entry)).rejects.toBeInstanceOf(ForcedFailure);

    expect(await statusOf(reminder)).toBe('pending');
    expect(
      await reminderRepository.findAllOwnedBy(reminder.userId)
    ).toHaveLength(1);
    expect(await processedEventsRepository.count()).toBe(0);
  });

  describe('work on a set of crops', () => {
    const DUE = '2026-12-12';

    const inTheSameBed = async (
      { crop }: Garden,
      count: number,
      overrides: Parameters<typeof PlantInstanceMother.create>[0] = {}
    ): Promise<PlantInstance[]> => {
      const { userId, bedId, plantId } = crop;
      const crops = Array.from({ length: count }, () =>
        PlantInstanceMother.create({ userId, bedId, plantId, ...overrides })
      );
      await plantInstanceRepository.saveMany(crops);

      return crops;
    };

    const reminderOf = async (
      { bed }: Garden,
      crops: readonly PlantInstance[],
      overrides: Parameters<typeof ReminderMother.forCrops>[2] = {}
    ): Promise<Reminder> => {
      const reminder = ReminderMother.forCrops(
        createBedId(bed.id),
        crops.map(({ id }) => id),
        { userId: bed.userId, scheduledDate: DUE, ...overrides }
      );
      await reminderRepository.create(reminder);

      return reminder;
    };

    const recordedOn = async (
      { bed }: Garden,
      crops: readonly PlantInstance[],
      type: CultivationLogType = 'watering'
    ): Promise<CultivationLogEntry> => {
      const entry = CultivationLogEntryMother.of(
        { type, scope: 'crops' },
        {
          userId: bed.userId,
          bedId: bed.id,
          plantInstanceIds: crops.map(({ id }) => id),
          date: SATURDAY,
          recordedAt: RECORDED_AT
        },
        'minimum'
      );
      await cultivationLogEntryRepository.create(entry);

      return entry;
    };

    const pendingOf = async (
      { bed }: Garden,
      crops: readonly PlantInstance[]
    ): Promise<Reminder[]> =>
      reminderRepository.findPendingForCrops(
        bed.userId,
        crops.map(({ id }) => id)
      );

    it('plans the next watering for its crops that still grow', async () => {
      const garden = await storedGarden();
      const growing = await inTheSameBed(garden, 2);
      const dead = await inTheSameBed(garden, 1, {
        growthStatus: CropGrowthStatus.DEAD
      });
      const due = await reminderOf(garden, [...growing, ...dead]);

      await reactTo(await recordedOn(garden, growing));

      expect(await statusOf(due)).toBe('completed');
      const next = await pendingOf(garden, growing);
      expect(
        next.map(({ target, scheduledDate }) => ({
          crops: new Set(target.plantInstanceIds),
          day: scheduledDate.toString()
        }))
      ).toEqual([
        {
          crops: new Set(growing.map(({ id }) => id)),
          day: WEEK_AFTER_SATURDAY
        }
      ]);
    });

    it('plans the next watering of the bed when it names every crop there', async () => {
      const garden = await storedGarden();
      const others = await inTheSameBed(garden, 2);
      const due = await storedReminder(garden);

      await reactTo(await recordedOn(garden, [garden.crop, ...others]));

      expect(await statusOf(due)).toBe('completed');
      expect(await pendingDays(garden)).toEqual([WEEK_AFTER_SATURDAY]);
    });

    it('leaves pending the reminder of the crops that remain when one was removed after the entry', async () => {
      const garden = await storedGarden();
      const [first, second] = (await inTheSameBed(garden, 2)) as [
        PlantInstance,
        PlantInstance
      ];
      const due = await reminderOf(garden, [first, second, garden.crop]);
      const entry = await recordedOn(garden, [first, second]);
      now = A_MINUTE_LATER;

      await reactTo(entry);
      await removeCrop(garden);

      expect(await statusOf(due)).toBe('pending');
      const [left] = await pendingOf(garden, [first]);
      expect(new Set(left?.target.plantInstanceIds)).toEqual(
        new Set([first.id, second.id])
      );
    });

    it('covers a reminder of 1000 crops and remembers every one of them', async () => {
      const garden = await storedGarden();
      const crops = await inTheSameBed(garden, 1000);
      const due = await reminderOf(garden, crops, { type: 'treatment' });
      const next = await reminderOf(garden, crops, {
        type: 'treatment',
        scheduledDate: '2026-12-16'
      });

      await reactTo(await recordedOn(garden, crops, 'treatment'));
      await reactTo(await recordedOn(garden, crops, 'treatment'));

      expect(await statusOf(due)).toBe('completed');
      expect(await statusOf(next)).toBe('pending');
      expect(await processedEventsRepository.count()).toBe(2 * 1000 + 2);
    });

    it('completes at most one future reminder for two entries of one day that run at once, and drops neither', async () => {
      for (let round = 0; round < ROUNDS; round++) {
        const garden = await storedGarden();
        const crops = await inTheSameBed(garden, 3);
        const reminders = [];
        for (const scheduledDate of ['2026-12-14', '2026-12-16']) {
          reminders.push(
            await reminderOf(garden, crops, { type: 'pruning', scheduledDate })
          );
        }
        const envelopes = [
          announced(await recordedOn(garden, crops, 'pruning')),
          announced(await recordedOn(garden, crops, 'pruning'))
        ];

        await Promise.all(
          envelopes.map((envelope) => handled(workLogged, envelope))
        );

        expect(await Promise.all(reminders.map(statusOf))).toEqual([
          'completed',
          'pending'
        ]);
        for (const { eventId } of envelopes) {
          expect(
            await processedEventsRepository.has(CONSUMER_NAME, eventId)
          ).toBe(true);
        }
      }
    });

    it('leaves nothing behind when the reaction fails after noting the day', async () => {
      const garden = await storedGarden();
      const crops = await inTheSameBed(garden, 2);
      const due = await reminderOf(garden, crops);
      const entry = await recordedOn(garden, crops);
      const noted = jest.spyOn(processedEventsRepository, 'claimAll');
      jest
        .spyOn(reminderRepository, 'create')
        .mockRejectedValueOnce(new ForcedFailure());

      await expect(reactTo(entry)).rejects.toBeInstanceOf(ForcedFailure);

      expect(noted).toHaveBeenCalledTimes(1);
      expect(await statusOf(due)).toBe('pending');
      expect(await processedEventsRepository.count()).toBe(0);
    });

    describe('that were pricked out together', () => {
      const prickedOut = async (
        { bed }: Garden,
        crops: readonly PlantInstance[]
      ): Promise<CultivationLogEntry> => {
        const entry = CultivationLogEntryMother.prickingOut({
          userId: bed.userId,
          bedId: bed.id,
          date: SATURDAY,
          plantInstanceIds: crops.map(({ id }) => id),
          recordedAt: RECORDED_AT
        });
        await cultivationLogEntryRepository.create(entry);

        return entry;
      };

      const plansOfEach = (
        garden: Garden,
        crops: readonly PlantInstance[]
      ): Promise<Reminder[]> =>
        Promise.all(
          crops.map((crop) =>
            reminderOf(garden, [crop], {
              type: 'prickingOut',
              scheduledDate: SATURDAY
            })
          )
        );

      it('completes the reminder of each crop once when the event is delivered twice', async () => {
        const garden = await storedGarden();
        const crops = await inTheSameBed(garden, 2);
        const plans = await plansOfEach(garden, crops);
        const envelope = announced(await prickedOut(garden, crops));

        await handled(workLogged, envelope);
        await handled(workLogged, envelope);

        const stored = await Promise.all(
          plans.map(({ id }) => reminderRepository.findOfAnyOwnerById(id))
        );
        expect(
          stored.map((plan) => [plan?.status, plan?.version])
        ).toStrictEqual([
          ['completed', 1],
          ['completed', 1]
        ]);
      });

      it('completes only the due reminder of a crop when another is scheduled within seven days', async () => {
        const garden = await storedGarden();
        const crops = await inTheSameBed(garden, 2);
        const due = await plansOfEach(garden, crops);
        const upcoming = await reminderOf(garden, crops.slice(0, 1), {
          type: 'prickingOut',
          scheduledDate: '2026-12-16'
        });

        await reactTo(await prickedOut(garden, crops));

        expect(await Promise.all(due.map(statusOf))).toEqual([
          'completed',
          'completed'
        ]);
        expect(await statusOf(upcoming)).toBe('pending');
      });

      it('leaves the reminder of both crops, which the move completes', async () => {
        const garden = await storedGarden();
        const crops = await inTheSameBed(garden, 2);
        const together = await reminderOf(garden, crops, {
          type: 'prickingOut',
          scheduledDate: SATURDAY
        });

        await reactTo(await prickedOut(garden, crops));

        expect(await statusOf(together)).toBe('pending');
      });
    });

    describe('that were transplanted together', () => {
      const transplanted = async (
        { bed }: Garden,
        overrides: EntryOverrides
      ): Promise<CultivationLogEntry> => {
        const entry = CultivationLogEntryMother.betweenLocations({
          userId: bed.userId,
          bedId: bed.id,
          date: SATURDAY,
          recordedAt: RECORDED_AT,
          ...overrides
        });
        await cultivationLogEntryRepository.create(entry);

        return entry;
      };

      const planOf = (
        garden: Garden,
        crops: readonly PlantInstance[]
      ): Promise<Reminder> =>
        reminderOf(garden, crops, {
          type: 'transplant',
          scheduledDate: SATURDAY
        });

      it('completes the reminder of each crop and leaves the one of both, which the move completes', async () => {
        const garden = await storedGarden();
        const crops = await inTheSameBed(garden, 2);
        const plans = await Promise.all(
          crops.map((crop) => planOf(garden, [crop]))
        );
        const together = await planOf(garden, crops);

        await reactTo(
          await transplanted(garden, {
            plantInstanceIds: crops.map(({ id }) => id)
          })
        );

        expect(await Promise.all(plans.map(statusOf))).toEqual([
          'completed',
          'completed'
        ]);
        expect(await statusOf(together)).toBe('pending');
      });

      it('completes the reminder of a crop that moved alone', async () => {
        const garden = await storedGarden();
        const [moved, stays] = await inTheSameBed(garden, 2);
        const due = await planOf(garden, [moved!]);
        const other = await planOf(garden, [stays!]);

        await reactTo(
          await transplanted(garden, { plantInstanceId: moved!.id })
        );

        expect(await statusOf(due)).toBe('completed');
        expect(await statusOf(other)).toBe('pending');
      });
    });
  });

  describe('work of an editor in the garden of another person', () => {
    const SCHEDULED = '2026-12-12';

    /** What the agenda holds, without the ids that differ between gardens. */
    const agendaOf = async (userId: string): Promise<string[]> =>
      (await reminderRepository.findAllOwnedBy(userId))
        .map((reminder) =>
          [
            reminder.type,
            reminder.target.scope,
            reminder.scheduledDate.toString(),
            reminder.status,
            reminder.resolutionCode ?? 'open',
            reminder.origin
          ].join(' ')
        )
        .sort((left, right) => left.localeCompare(right));

    const agendaAfter = async (
      type: CultivationLogType,
      recordedBy: string
    ): Promise<string[]> => {
      const garden = await storedGarden();
      const { bed } = garden;
      for (const planned of REMINDER_TYPES) {
        await storedReminder(garden, {
          type: planned,
          scheduledDate: SCHEDULED,
          ...(planned === 'treatment' && { anomalySlug: 'aphid' })
        });
      }
      const entry = CultivationLogEntryMother.of(
        { type, scope: type === 'transplant' ? 'instance' : 'bed' },
        {
          userId: bed.userId,
          bedId: bed.id,
          date: SATURDAY,
          recordedAt: RECORDED_AT,
          recordedBy
        },
        'minimum'
      );
      await cultivationLogEntryRepository.create(entry);

      await reactTo(entry);

      return agendaOf(bed.userId);
    };

    it.each([...REPORTABLE_LOG_TYPES])(
      'leaves the reminders after a %s as the same work of the owner does',
      async (type) => {
        const afterTheOwner = await agendaAfter(type, 'garden-owner');
        const afterTheEditor = await agendaAfter(type, 'garden-editor');

        expect(afterTheEditor).toEqual(afterTheOwner);
        expect(afterTheEditor.length).toBeGreaterThanOrEqual(
          REMINDER_TYPES.length
        );
      }
    );

    const agendaOfTheCropThatLeft = async (
      recordedBy: string
    ): Promise<string[]> => {
      const garden = await storedGarden();
      const { bed } = garden;
      const unshared = BedFactory.create({ userId: bed.userId });
      await bedRepository.save(unshared);
      const crop = PlantInstanceMother.withTransplants(
        [createBedId(bed.id), createBedId(unshared.id)],
        [SATURDAY],
        { userId: garden.crop.userId, plantId: garden.crop.plantId }
      );
      await plantInstanceRepository.save(crop);
      await reminderRepository.create(
        ReminderMother.forCrop(createBedId(unshared.id), crop.id, {
          userId: bed.userId,
          type: 'fertilization',
          scheduledDate: WEDNESDAY
        })
      );
      const entry = CultivationLogEntryMother.of(
        { type: 'fertilization', scope: 'bed' },
        {
          userId: bed.userId,
          bedId: bed.id,
          date: WEDNESDAY,
          recordedAt: RECORDED_AT,
          recordedBy
        },
        'minimum'
      );
      await cultivationLogEntryRepository.create(entry);

      await reactTo(entry);

      return agendaOf(bed.userId);
    };

    it('treats the reminder of a crop that has left the bed as the owner does', async () => {
      const afterTheOwner = await agendaOfTheCropThatLeft('garden-owner');
      const afterTheEditor = await agendaOfTheCropThatLeft('garden-editor');

      expect(afterTheEditor).toEqual(afterTheOwner);
      expect(afterTheEditor).toEqual([
        `fertilization crops ${WEDNESDAY} completed actionLogged user`
      ]);
    });

    it('still updates the reminders when the access ended before the reaction', async () => {
      const { ownerId, editorId, sharedId } = await storedSharedGarden(context);
      const garden = await storedGarden(createUserId(ownerId), sharedId);
      const due = await storedReminder(garden);
      const entry = await recorded(garden, {
        date: SATURDAY,
        locationId: sharedId,
        recordedBy: 'garden-editor'
      });
      const accesses = context.container.resolve('locationAccessRepository');
      await accesses.deleteAllByLocation(sharedId);
      expect(await accesses.findAllByEditor(editorId)).toEqual([]);

      await reactTo(entry);

      expect(await statusOf(due)).toBe('completed');
      expect(await pendingDays(garden)).toEqual([WEEK_AFTER_SATURDAY]);
    });
  });

  describe('a bed deleted while the system reacts', () => {
    it('leaves no pending watering when it ends first', async () => {
      const garden = await storedGarden();
      await storedReminder(garden);
      const entry = await recorded(garden, { date: SATURDAY });

      await reactWhile(entry, () => deleteBed(garden));

      expect(await pendingDays(garden)).toEqual([]);
    });

    it('leaves no pending watering whatever ends first', async () => {
      for (let round = 0; round < ROUNDS; round++) {
        const garden = await storedGarden();
        await storedReminder(garden);
        const entry = await recorded(garden, { date: SATURDAY });

        await Promise.all([reactTo(entry), deleteBed(garden)]);

        expect(await pendingDays(garden)).toEqual([]);
      }
    });
  });

  describe('the only crop removed while the system reacts', () => {
    const NEXT_WATERING = `pending ${WEEK_AFTER_SATURDAY}`;

    const wateredGarden = async (): Promise<{
      garden: Garden;
      due: Reminder;
      entry: CultivationLogEntry;
    }> => {
      const garden = await storedGarden();
      const due = await storedReminder(garden);

      return {
        garden,
        due,
        entry: await recorded(garden, { date: SATURDAY })
      };
    };

    const expectCompletedByWork = async (due: Reminder): Promise<void> => {
      const stored = await reminderRepository.findOfAnyOwnerById(due.id);
      expect(stored?.toPrimitives()).toMatchObject({
        status: 'completed',
        resolutionCode: 'actionLogged'
      });
    };

    const otherRemindersThan = async (due: Reminder): Promise<string[]> =>
      (await reminderRepository.findAllOwnedBy(due.userId))
        .filter(
          ({ id, target }) => id !== due.id && target.bedId === due.target.bedId
        )
        .map(
          ({ status, scheduledDate }) => `${status} ${scheduledDate.toString()}`
        );

    it('keeps the next watering when the reaction ends before the removal', async () => {
      const { garden, due, entry } = await wateredGarden();
      await reactTo(entry);
      now = A_MINUTE_LATER;

      await removeCrop(garden);

      await expectCompletedByWork(due);
      expect(await otherRemindersThan(due)).toEqual([NEXT_WATERING]);
    });

    it('keeps the next watering when the reaction read the crop before the removal', async () => {
      const { garden, due, entry } = await wateredGarden();

      await reactWhile(entry, () => removeCrop(garden));

      await expectCompletedByWork(due);
      expect(await otherRemindersThan(due)).toEqual([NEXT_WATERING]);
    });

    it('plans no other watering when the removal ends before the reaction', async () => {
      const { garden, due, entry } = await wateredGarden();
      await removeCrop(garden);
      expect(await statusOf(due)).toBe('pending');

      await reactTo(entry);

      await expectCompletedByWork(due);
      expect(await otherRemindersThan(due)).toEqual([]);
    });

    it('completes the watering and leaves at most the next one, whatever ends first', async () => {
      for (let round = 0; round < ROUNDS; round++) {
        const { garden, due, entry } = await wateredGarden();

        await Promise.all([reactTo(entry), removeCrop(garden)]);

        await expectCompletedByWork(due);
        expect([[], [NEXT_WATERING]]).toContainEqual(
          await otherRemindersThan(due)
        );
      }
    });
  });

  describe('an erased account', () => {
    const eraseDueAccounts = (): Promise<unknown> => {
      const { db, client } = context;

      return new EraseDueAccounts({
        authRepository: new MongoAuthRepository({ db }),
        ownedRecordsEraser: new MongoOwnedRecordsEraser({ db }),
        authorEraser: new MongoAuthorEraser({ db }),
        plantLikesCounterRepository: new MongoPlantLikesCounterRepository({
          db
        }),
        unitOfWork: new MongoUnitOfWork({
          DBClient: client,
          logger: silentLogger
        }),
        clock: () => NOW,
        logger: silentLogger,
        sessionLifetimeMs: SESSION_LIFETIME_MS
      }).execute();
    };

    const gardenOfErasedAccount = async (): Promise<{
      garden: Garden;
      entry: CultivationLogEntry;
    }> => {
      const user = UserMother.pendingDeletion(
        UserMother.active(),
        new Date('2026-12-12T10:00:00.000Z')
      );
      await new MongoAuthRepository({ db: context.db }).create(user);
      const garden = await storedGarden(user.id);
      await storedReminder(garden);

      return { garden, entry: await recorded(garden, { date: SATURDAY }) };
    };

    const ownedReminders = ({ bed }: Garden): Promise<Reminder[]> =>
      reminderRepository.findAllOwnedBy(bed.userId);

    it('owns no reminder after a reaction that comes later', async () => {
      const { garden, entry } = await gardenOfErasedAccount();
      await eraseDueAccounts();

      await reactTo(entry);

      expect(await ownedReminders(garden)).toEqual([]);
    });

    it('owns no reminder when it is erased while the system reacts', async () => {
      const { garden, entry } = await gardenOfErasedAccount();

      await reactWhile(entry, eraseDueAccounts);

      expect(await ownedReminders(garden)).toEqual([]);
    });
  });
});
