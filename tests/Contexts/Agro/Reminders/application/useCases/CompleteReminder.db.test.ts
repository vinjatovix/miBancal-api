import { asClass, asValue } from 'awilix';
import { MongoError } from 'mongodb';
import { v7 as uuidv7 } from 'uuid';

import { up as createProcessedEventsCollection } from '../../../../../../migrations/scripts/20261116120000-create-processed-events-collection.js';
import type { ContainerCradle } from '../../../../../../src/apps/agroApi/container.js';
import { MongoAnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyRepository.js';
import { createBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { MongoGardenInputRepository } from '../../../../../../src/Contexts/Agro/GardenInputs/infrastructure/persistence/MongoGardenInputRepository.js';
import type { PlantRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import { PlantQueryMapper } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantRepository } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import { UpdateRemindersOnWorkLoggedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/UpdateRemindersOnWorkLoggedConsumer.js';
import {
  type CompletedReminder,
  CompleteReminder
} from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/CompleteReminder.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { MongoReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import { DomainException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { UserMother } from '../../../../Auth/domain/mothers/UserMother.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { PlantKnowledgeBuilder } from '../../../Plants/domain/mothers/PlantKnowledgeBuilder.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const ACTOR = 'gardener';
const SUNDAY = '2026-12-06';
const MONDAY = '2026-12-07';
const WEDNESDAY = '2026-12-09';
const THURSDAY = '2026-12-10';
const FRIDAY = '2026-12-11';
const TODAY = '2026-12-12';
const WEEK_AFTER_MONDAY = '2026-12-14';
const FIVE_DAYS_AFTER_THURSDAY = '2026-12-15';
const WEEK_AFTER_THURSDAY = '2026-12-17';
const IN_SIX_DAYS = '2026-12-18';
const WEEK_AFTER_FRIDAY = '2026-12-18';
const WEEK_FROM_TODAY = '2026-12-19';
const NOW = new Date('2026-12-12T18:20:00.000Z');
const A_MINUTE_LATER = new Date('2026-12-12T18:21:00.000Z');

type Components = Omit<ContainerCradle, 'bedRepository' | 'plantRepository'> & {
  bedRepository: BedRepository;
  plantRepository: PlantRepository;
};

class ForcedFailure extends Error {}

const transientError = (): MongoError => {
  const error = new MongoError('write conflict');
  error.addErrorLabel('TransientTransactionError');

  return error;
};

describe('CompleteReminder on MongoDB', () => {
  let context: DbTestContext;
  let components: Components;
  let workLogged: UpdateRemindersOnWorkLoggedConsumer;
  let now: Date;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
      clock: asValue(() => now),
      plantQueryMapper: asClass(PlantQueryMapper).singleton(),
      plantRepository: asClass(MongoPlantRepository).singleton(),
      gardenInputRepository: asClass(MongoGardenInputRepository).singleton(),
      anomalyRepository: asClass(MongoAnomalyRepository).singleton(),
      reminderRepository: asClass(MongoReminderRepository).singleton(),
      cultivationLogEntryRepository: asClass(
        MongoCultivationLogEntryRepository
      ).singleton(),
      completeReminder: asClass(CompleteReminder).singleton()
    });
    components = context.container.cradle;
    workLogged = new UpdateRemindersOnWorkLoggedConsumer(components);
    await createProcessedEventsCollection(context.db);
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

  const storedBed = async (userId = UserMother.active().id): Promise<Bed> => {
    const bed = BedFactory.create({ userId, locationId: null });
    await components.bedRepository.save(bed);

    return bed;
  };

  const plantWateredWeekly = async () => {
    const plant = PlantFactory.create({
      knowledge: PlantKnowledgeBuilder.wateredAs('weekly')
    });
    await components.plantRepository.save(plant);

    return plant;
  };

  const bedWateredWeekly = async (): Promise<Bed> => {
    const bed = await storedBed();
    const plant = await plantWateredWeekly();
    await components.plantInstanceRepository.save(
      PlantInstanceMother.create({
        userId: bed.userId,
        bedId: bed.id,
        plantId: plant.id
      })
    );

    return bed;
  };

  const planned = async (
    bed: Bed,
    scheduledDate: string
  ): Promise<Reminder> => {
    const reminder = ReminderMother.forBed(bed.id, {
      userId: bed.userId,
      scheduledDate
    });
    await components.reminderRepository.create(reminder);

    return reminder;
  };

  const water = (
    { id, userId, version }: Reminder,
    date: string
  ): Promise<CompletedReminder> =>
    components.completeReminder.execute(
      { id, userId, type: 'watering', date },
      ACTOR,
      [version]
    );

  const writtenByHand = async (
    bed: Bed,
    date: string,
    recordedAt = NOW
  ): Promise<CultivationLogEntry> => {
    const entry = CultivationLogEntryMother.forBed({
      userId: bed.userId,
      bedId: bed.id,
      date,
      recordedAt
    });
    await components.cultivationLogEntryRepository.create(entry);

    return entry;
  };

  const reactTo = (entry: CultivationLogEntry): Promise<void> =>
    workLogged.handle({
      eventId: uuidv7(),
      eventName: 'cultivation-log-entry.recorded',
      aggregateId: entry.id,
      occurredAt: entry.recordedAt.toISOString(),
      payload: { ownerId: entry.userId }
    });

  const pendingOf = ({ userId, id }: Bed): Promise<Reminder[]> =>
    components.reminderRepository.findPendingForBed(userId, id);

  const pendingDays = async (bed: Bed): Promise<string[]> =>
    (await pendingOf(bed))
      .map(({ scheduledDate }) => scheduledDate.toString())
      .sort((left, right) => left.localeCompare(right));

  const statusOf = async ({ id }: Reminder): Promise<string | undefined> =>
    (await components.reminderRepository.findOfAnyOwnerById(id))?.status;

  const logOf = ({ userId }: Bed): Promise<CultivationLogEntry[]> =>
    components.cultivationLogEntryRepository.findAllOwnedBy(userId);

  const loggedDays = async (bed: Bed): Promise<string[]> =>
    (await logOf(bed)).map(({ date }) => date.toString());

  /** Watered on Monday by hand, and the worker planned the next one. */
  const plannedFromMonday = async (bed: Bed): Promise<Reminder> => {
    await planned(bed, MONDAY);
    await reactTo(await writtenByHand(bed, MONDAY));
    const [next, ...others] = await pendingOf(bed);

    expect(others).toEqual([]);
    expect(next?.scheduledDate.toString()).toBe(WEEK_AFTER_MONDAY);

    return next!;
  };

  it('stores the completion, its entry and the next watering, counted from the day of the work', async () => {
    const bed = await bedWateredWeekly();
    const reminder = await planned(bed, THURSDAY);

    const { entries, nextReminders } = await water(reminder, THURSDAY);

    const completed = await components.reminderRepository.findOfAnyOwnerById(
      reminder.id
    );
    expect(completed?.toPrimitives()).toMatchObject({
      status: 'completed',
      resolvedAt: NOW,
      recordedEntryIds: entries.map(({ id }) => id),
      version: 1
    });
    expect(
      (await logOf(bed)).map((entry) => entry.toPrimitives())
    ).toMatchObject([
      {
        id: entries[0]?.id,
        scope: 'bed',
        bedId: bed.id,
        type: 'watering',
        date: THURSDAY,
        recordedAt: NOW
      }
    ]);
    expect(await pendingDays(bed)).toEqual([WEEK_AFTER_THURSDAY]);
    const [next] = await pendingOf(bed);
    expect(next?.toPrimitives()).toEqual(nextReminders[0]?.toPrimitives());
    expect(next?.toPrimitives().cause).toEqual({
      kind: 'followUp',
      previousReminderId: reminder.id
    });
  });

  it('announces no recorded entry', async () => {
    await water(await planned(await bedWateredWeekly(), THURSDAY), THURSDAY);

    expect(
      await context.db
        .collection('outbox')
        .countDocuments({ eventName: 'cultivation-log-entry.recorded' })
    ).toBe(0);
  });

  it('plans nothing while another later watering is pending', async () => {
    const bed = await bedWateredWeekly();
    const reminder = await planned(bed, THURSDAY);
    const other = await planned(bed, FIVE_DAYS_AFTER_THURSDAY);

    await water(reminder, THURSDAY);

    expect((await pendingOf(bed)).map(({ id }) => id)).toEqual([other.id]);
  });

  it('counts from today a watering done before its day', async () => {
    const bed = await bedWateredWeekly();

    await water(await planned(bed, IN_SIX_DAYS), TODAY);

    expect(await pendingDays(bed)).toEqual([WEEK_FROM_TODAY]);
  });

  describe('with the day before the last watering in the log', () => {
    it('records its own day and counts from that last one', async () => {
      const bed = await bedWateredWeekly();
      const next = await plannedFromMonday(bed);

      await water(next, SUNDAY);

      expect(await loggedDays(bed)).toEqual([SUNDAY, MONDAY]);
      const pending = await pendingOf(bed);
      expect(pending.map((reminder) => reminder.toPrimitives())).toMatchObject([
        {
          scheduledDate: WEEK_AFTER_MONDAY,
          cause: { kind: 'followUp', previousReminderId: next.id }
        }
      ]);
    });

    it('plans nothing while another later watering is pending', async () => {
      const bed = await bedWateredWeekly();
      const next = await plannedFromMonday(bed);
      await planned(bed, FRIDAY);

      await water(next, SUNDAY);

      expect(await pendingDays(bed)).toEqual([FRIDAY]);
    });

    it('counts from that last one before the worker reacts to it', async () => {
      const bed = await bedWateredWeekly();
      const reminder = await planned(bed, WEDNESDAY);
      await writtenByHand(bed, FRIDAY);

      await water(reminder, WEDNESDAY);

      expect(await pendingDays(bed)).toEqual([WEEK_AFTER_FRIDAY]);
    });
  });

  it('records the watering of a bed without crops and plans nothing', async () => {
    const bed = await storedBed();

    await water(await planned(bed, THURSDAY), THURSDAY);

    expect(await loggedDays(bed)).toEqual([THURSDAY]);
    expect(await pendingDays(bed)).toEqual([]);
  });

  it('records crops moved since in their old bed and plans in the new one', async () => {
    const oldBed = await storedBed();
    const newBed = await storedBed(oldBed.userId);
    const { id: plantId } = await plantWateredWeekly();
    const peppers = [1, 2].map(() =>
      PlantInstanceMother.withTransplants(
        [createBedId(oldBed.id), createBedId(newBed.id)],
        [FRIDAY],
        { userId: oldBed.userId, plantId }
      )
    );
    for (const pepper of peppers) {
      await components.plantInstanceRepository.save(pepper);
    }
    const ids = peppers.map(({ id }) => id);
    const reminder = ReminderMother.forCrops(newBed.id, ids, {
      userId: oldBed.userId
    });
    await components.reminderRepository.create(reminder);

    const { nextReminders } = await water(reminder, THURSDAY);

    expect(
      (await logOf(oldBed)).map((entry) => entry.toPrimitives())
    ).toMatchObject([{ bedId: oldBed.id, plantInstanceIds: ids }]);
    expect(nextReminders.map((next) => next.toPrimitives())).toMatchObject([
      {
        bedId: newBed.id,
        plantInstanceIds: ids,
        scheduledDate: WEEK_AFTER_THURSDAY
      }
    ]);
  });

  it('completes only the chosen one of two overdue waterings', async () => {
    const bed = await bedWateredWeekly();
    const other = await planned(bed, MONDAY);
    const chosen = await planned(bed, THURSDAY);

    await water(chosen, TODAY);

    expect(await statusOf(chosen)).toBe('completed');
    expect(await statusOf(other)).toBe('pending');
    expect(await pendingDays(bed)).toEqual([MONDAY, WEEK_FROM_TODAY]);
  });

  it('keeps the next watering when the same work is written by hand afterwards', async () => {
    const bed = await bedWateredWeekly();
    const { nextReminders } = await water(await planned(bed, TODAY), TODAY);
    now = A_MINUTE_LATER;

    await reactTo(await writtenByHand(bed, TODAY, A_MINUTE_LATER));

    expect((await pendingOf(bed)).map(({ id }) => id)).toEqual(
      nextReminders.map(({ id }) => id)
    );
    expect(await pendingDays(bed)).toEqual([WEEK_FROM_TODAY]);
  });

  describe('when a write fails', () => {
    const expectNothingStored = async (
      bed: Bed,
      reminder: Reminder
    ): Promise<void> => {
      const stored = await components.reminderRepository.findOfAnyOwnerById(
        reminder.id
      );
      expect(stored?.toPrimitives()).toEqual(reminder.toPrimitives());
      expect((await pendingOf(bed)).map(({ id }) => id)).toEqual([reminder.id]);
      expect(await logOf(bed)).toEqual([]);
      expect(
        await context.db.collection('processed_events').countDocuments()
      ).toBe(0);
    };

    it.each([
      [
        'of the entries',
        () => jest.spyOn(components.cultivationLogEntryRepository, 'createMany')
      ],
      [
        'of the last note, after the next watering',
        () => jest.spyOn(components.loggedWorkLedger, 'note')
      ]
    ])('leaves everything as it was: that %s', async (_label, write) => {
      const bed = await bedWateredWeekly();
      const reminder = await planned(bed, THURSDAY);
      const failing = write().mockRejectedValueOnce(new ForcedFailure());

      await expect(water(reminder, THURSDAY)).rejects.toBeInstanceOf(
        ForcedFailure
      );

      expect(failing).toHaveBeenCalledTimes(1);
      await expectNothingStored(bed, reminder);
    });

    it('stores everything once when the transaction is tried again', async () => {
      const bed = await bedWateredWeekly();
      const reminder = await planned(bed, THURSDAY);
      jest
        .spyOn(components.loggedWorkLedger, 'note')
        .mockRejectedValueOnce(transientError());

      const completed = await water(reminder, THURSDAY);

      expect(completed.reminder.version).toBe(1);
      expect(completed.nextReminders).toHaveLength(1);
      expect(await loggedDays(bed)).toEqual([THURSDAY]);
      expect(await pendingDays(bed)).toEqual([WEEK_AFTER_THURSDAY]);
    });
  });

  it('lets only one of two completions at once through', async () => {
    const bed = await bedWateredWeekly();
    const reminder = await planned(bed, THURSDAY);

    const outcomes = await Promise.allSettled([
      water(reminder, THURSDAY),
      water(reminder, THURSDAY)
    ]);

    expect(
      outcomes
        .map(({ status }) => status)
        .sort((left, right) => left.localeCompare(right))
    ).toEqual(['fulfilled', 'rejected']);
    expect(
      outcomes.flatMap((outcome) =>
        outcome.status === 'rejected' ? [outcome.reason as unknown] : []
      )
    ).toEqual([expect.any(DomainException)]);
    expect(await loggedDays(bed)).toEqual([THURSDAY]);
    expect(await pendingDays(bed)).toEqual([WEEK_AFTER_THURSDAY]);
  });
});
