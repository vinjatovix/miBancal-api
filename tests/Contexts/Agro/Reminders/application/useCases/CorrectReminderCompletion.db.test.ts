import { asClass, asValue } from 'awilix';
import { v7 as uuidv7 } from 'uuid';

import { up as createProcessedEventsCollection } from '../../../../../../migrations/scripts/20261116120000-create-processed-events-collection.js';
import type { ContainerCradle } from '../../../../../../src/apps/agroApi/container.js';
import { MongoAnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyRepository.js';
import { createBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { MongoGardenInputRepository } from '../../../../../../src/Contexts/Agro/GardenInputs/infrastructure/persistence/MongoGardenInputRepository.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import type { PlantRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import { PlantQueryMapper } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantRepository } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import { UpdateRemindersOnWorkLoggedConsumer } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/UpdateRemindersOnWorkLoggedConsumer.js';
import {
  type CompletedReminder,
  CompleteReminder
} from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/CompleteReminder.js';
import { CorrectReminderCompletion } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/CorrectReminderCompletion.js';
import type { WorkDone } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/interfaces/CompleteReminderInput.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { MongoReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import { DomainException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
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
const MONDAY = '2026-12-07';
const WEDNESDAY = '2026-12-09';
const THURSDAY = '2026-12-10';
const WEEK_AFTER_WEDNESDAY = '2026-12-16';
const WEEK_AFTER_THURSDAY = '2026-12-17';
const TODAY = '2026-12-12';
const ANOTHER_DAY = '2026-12-20';
const NOW = new Date('2026-12-12T18:20:00.000Z');
const A_MINUTE_LATER = new Date('2026-12-12T18:21:00.000Z');
const WATERED_ON_THURSDAY: WorkDone = { type: 'watering', date: THURSDAY };
const WATERED_ON_WEDNESDAY: WorkDone = { type: 'watering', date: WEDNESDAY };
const WITH_TWENTY_LITERS: WorkDone = {
  ...WATERED_ON_THURSDAY,
  details: { amountLiters: 20 }
};

type Components = Omit<ContainerCradle, 'bedRepository' | 'plantRepository'> & {
  bedRepository: BedRepository;
  plantRepository: PlantRepository;
};

class ForcedFailure extends Error {}

describe('CorrectReminderCompletion on MongoDB', () => {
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
      completeReminder: asClass(CompleteReminder).singleton(),
      correctReminderCompletion: asClass(CorrectReminderCompletion).singleton()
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

  const storedPlant = async (): Promise<Plant> => {
    const plant = PlantFactory.create({
      knowledge: PlantKnowledgeBuilder.wateredAs('weekly')
    });
    await components.plantRepository.save(plant);

    return plant;
  };

  const storedReminder = async (reminder: Reminder): Promise<Reminder> => {
    await components.reminderRepository.create(reminder);

    return reminder;
  };

  const complete = (
    { id, userId, version }: Reminder,
    done: WorkDone
  ): Promise<CompletedReminder> =>
    components.completeReminder.execute({ ...done, id, userId }, ACTOR, [
      version
    ]);

  const correct = (
    { id, userId, version }: Reminder,
    done: WorkDone
  ): Promise<CompletedReminder> => {
    now = A_MINUTE_LATER;

    return components.correctReminderCompletion.execute(
      { ...done, id, userId, username: ACTOR },
      [version]
    );
  };

  /** A bed with one crop watered weekly, completed as watered on Thursday. */
  const wateredBed = async () => {
    const bed = await storedBed();
    const plant = await storedPlant();
    await storedCrop(bed, plant);
    const planned = await storedReminder(
      ReminderMother.forBed(bed.id, {
        userId: bed.userId,
        scheduledDate: THURSDAY
      })
    );
    const { reminder, entries, nextReminders } = await complete(
      planned,
      WATERED_ON_THURSDAY
    );
    const [next] = nextReminders;
    expect(next?.scheduledDate.toString()).toBe(WEEK_AFTER_THURSDAY);

    return { bed, reminder, entry: entries[0]!, next: next! };
  };

  const storedCrop = async (bed: Bed, plant: Plant): Promise<PlantInstance> => {
    const crop = PlantInstanceMother.create({
      userId: bed.userId,
      bedId: bed.id,
      plantId: plant.id
    });
    await components.plantInstanceRepository.save(crop);

    return crop;
  };

  const wateredCrops = async () => {
    const bed = await storedBed();
    const plant = await storedPlant();
    const stays = await storedCrop(bed, plant);
    const moves = await storedCrop(bed, plant);
    const planned = await storedReminder(
      ReminderMother.forCrops(bed.id, [stays.id, moves.id], {
        userId: bed.userId,
        scheduledDate: THURSDAY
      })
    );
    const { reminder } = await complete(planned, WATERED_ON_THURSDAY);

    return { bed, stays, moves, reminder };
  };

  const moveToAnotherBed = async (
    crop: PlantInstance,
    from: Bed
  ): Promise<Bed> => {
    const { id, userId, plantId } = crop;
    const to = await storedBed(from.userId);
    await components.plantInstanceRepository.updateWithDiff(
      crop.toPrimitives(),
      PlantInstanceMother.withTransplants(
        [createBedId(from.id), createBedId(to.id)],
        [TODAY],
        { id, userId, plantId }
      ).toPrimitives()
    );
    await components.unitOfWork.run(() =>
      components.cropMoveFollower.follow({
        ownerId: userId,
        crops: [{ id, toSeedbed: false }],
        on: CalendarDate.parse(TODAY, 'day'),
        at: now
      })
    );

    return to;
  };

  const wateredCropsNowApart = async () => {
    const watered = await wateredCrops();
    const otherBed = await moveToAnotherBed(watered.moves, watered.bed);
    const ofTheMoved = (await nextPendingOf(watered.bed)).find(
      ({ target }) => target.bedId === otherBed.id
    )!;

    return { ...watered, otherBed, ofTheMoved };
  };

  const nextPendingOf = async ({ userId }: Bed): Promise<Reminder[]> =>
    (await components.reminderRepository.findAllOwnedBy(userId)).filter(
      (reminder) => reminder.isPending()
    );

  const plannedFor = (reminders: readonly Reminder[]) =>
    reminders
      .map(({ target, scheduledDate }) => ({
        bedId: target.bedId,
        crops: target.plantInstanceIds,
        day: scheduledDate.toString()
      }))
      .sort((left, right) => left.bedId.localeCompare(right.bedId));

  const changeByPerson = async (
    reminder: Reminder,
    change: (reminder: Reminder) => void
  ): Promise<void> => {
    const before = reminder.toPrimitives();
    change(reminder);
    await components.reminderRepository.updateWithDiff(
      before,
      reminder.toPrimitives()
    );
  };

  const dismissByPerson = (reminder: Reminder): Promise<void> =>
    changeByPerson(reminder, (next) => {
      next.dismiss(undefined, ACTOR, NOW);
    });

  const primitivesOf = async ({ id }: Reminder) =>
    (
      await components.reminderRepository.findOfAnyOwnerById(id)
    )?.toPrimitives();

  const pendingOf = ({ userId, id }: Bed): Promise<Reminder[]> =>
    components.reminderRepository.findPendingForBed(userId, id);

  const pendingDays = async (bed: Bed): Promise<string[]> =>
    (await pendingOf(bed)).map(({ scheduledDate }) => scheduledDate.toString());

  const logOf = async ({ userId }: Bed) =>
    (await components.cultivationLogEntryRepository.findAllOwnedBy(userId)).map(
      (entry) => entry.toPrimitives()
    );

  const agendaOf = async ({ userId }: Bed) =>
    (await components.reminderRepository.findAllOwnedBy(userId))
      .map((reminder) => reminder.toPrimitives())
      .sort((left, right) => left.id.localeCompare(right.id));

  const storedStateOf = async (bed: Bed) => ({
    reminders: await agendaOf(bed),
    entries: await logOf(bed),
    notes: await context.db.collection('processed_events').countDocuments()
  });

  it('adds the litres to the same day and leaves the next watering as it is', async () => {
    const { bed, reminder, entry, next } = await wateredBed();

    const corrected = await correct(reminder, WITH_TWENTY_LITERS);

    const log = await logOf(bed);
    expect(log).toMatchObject([
      {
        id: corrected.entries[0]?.id,
        date: THURSDAY,
        details: { amountLiters: 20 },
        recordedAt: A_MINUTE_LATER
      }
    ]);
    expect(log[0]?.id).not.toBe(entry.id);
    expect(await primitivesOf(reminder)).toMatchObject({
      status: 'completed',
      resolvedAt: A_MINUTE_LATER,
      recordedEntryIds: [log[0]?.id],
      version: 2
    });
    expect(corrected.nextReminders).toEqual([]);
    expect(await primitivesOf(next)).toEqual(next.toPrimitives());
    expect(await agendaOf(bed)).toHaveLength(2);
  });

  it('leaves one entry when it is corrected twice', async () => {
    const { bed, reminder } = await wateredBed();
    const first = await correct(reminder, WITH_TWENTY_LITERS);

    const second = await correct(first.reminder, WATERED_ON_THURSDAY);

    expect((await logOf(bed)).map(({ id }) => id)).toEqual(
      second.entries.map(({ id }) => id)
    );
  });

  it('plans the next watering again from the day before', async () => {
    const { bed, reminder, next } = await wateredBed();

    const { nextReminders } = await correct(reminder, WATERED_ON_WEDNESDAY);

    expect((await logOf(bed)).map(({ date }) => date)).toEqual([WEDNESDAY]);
    const pending = await pendingOf(bed);
    expect(pending.map((watering) => watering.toPrimitives())).toEqual(
      nextReminders.map((watering) => watering.toPrimitives())
    );
    expect(await pendingDays(bed)).toEqual([WEEK_AFTER_WEDNESDAY]);
    expect(pending[0]?.toPrimitives().cause).toEqual({
      kind: 'followUp',
      previousReminderId: reminder.id
    });
    expect(await primitivesOf(next)).toBeUndefined();
  });

  it.each([
    ['adding litres', WITH_TWENTY_LITERS],
    ['changing the day', WATERED_ON_WEDNESDAY]
  ])(
    'plans none after the next one was dismissed: %s',
    async (_label, done) => {
      const { bed, reminder, next } = await wateredBed();
      await dismissByPerson(next);

      const { nextReminders } = await correct(reminder, done);

      expect(nextReminders).toEqual([]);
      expect(await pendingDays(bed)).toEqual([]);
      expect(await logOf(bed)).toHaveLength(1);
    }
  );

  it.each<[string, (reminder: Reminder) => void]>([
    [
      'dismissed',
      (next) => {
        next.dismiss(undefined, ACTOR, NOW);
      }
    ],
    [
      'completed',
      (next) => {
        next.complete(ACTOR, NOW);
      }
    ],
    [
      'moved to another day',
      (next) => {
        next.reschedule(CalendarDate.parse(ANOTHER_DAY, 'day'), ACTOR, NOW);
      }
    ]
  ])(
    'plans again only for the crop whose next watering nobody touched when that of the other was %s',
    async (_label, change) => {
      const { bed, stays, reminder, ofTheMoved } = await wateredCropsNowApart();
      await changeByPerson(ofTheMoved, change);
      const touched = await primitivesOf(ofTheMoved);

      const { nextReminders } = await correct(reminder, WATERED_ON_WEDNESDAY);

      const again = {
        bedId: bed.id,
        crops: [stays.id],
        day: WEEK_AFTER_WEDNESDAY
      };
      expect(plannedFor(nextReminders)).toEqual([again]);
      expect(
        plannedFor(
          (await nextPendingOf(bed)).filter(({ id }) => id !== ofTheMoved.id)
        )
      ).toEqual([again]);
      expect(await primitivesOf(ofTheMoved)).toEqual(touched);
    }
  );

  it('plans again both parts of a next watering that nobody touched', async () => {
    const { bed, otherBed, stays, moves, reminder } =
      await wateredCropsNowApart();

    const { nextReminders } = await correct(reminder, WATERED_ON_WEDNESDAY);

    const pending = await nextPendingOf(bed);
    expect(plannedFor(pending)).toEqual(
      [
        { bedId: bed.id, crops: [stays.id], day: WEEK_AFTER_WEDNESDAY },
        { bedId: otherBed.id, crops: [moves.id], day: WEEK_AFTER_WEDNESDAY }
      ].sort((left, right) => left.bedId.localeCompare(right.bedId))
    );
    expect(plannedFor(nextReminders)).toEqual(plannedFor(pending));
  });

  it('plans again one next watering for the crops that are still together', async () => {
    const { bed, stays, moves, reminder } = await wateredCrops();

    await correct(reminder, WATERED_ON_WEDNESDAY);

    expect(plannedFor(await nextPendingOf(bed))).toEqual([
      {
        bedId: bed.id,
        crops: [stays.id, moves.id],
        day: WEEK_AFTER_WEDNESDAY
      }
    ]);
  });

  it('keeps a next watering moved by a person when the day changes', async () => {
    const { bed, reminder, next } = await wateredBed();
    await changeByPerson(next, (watering) => {
      watering.reschedule(CalendarDate.parse(ANOTHER_DAY, 'day'), ACTOR, NOW);
    });
    const moved = await primitivesOf(next);

    const { nextReminders } = await correct(reminder, WATERED_ON_WEDNESDAY);

    expect(nextReminders).toEqual([]);
    expect(await primitivesOf(next)).toEqual(moved);
    expect(await pendingDays(bed)).toEqual([ANOTHER_DAY]);
    expect((await logOf(bed)).map(({ date }) => date)).toEqual([WEDNESDAY]);
  });

  it('records the work again when its entry was already deleted, without touching the agenda', async () => {
    const { bed, reminder, entry, next } = await wateredBed();
    await components.cultivationLogEntryRepository.deleteOwned(
      entry.id,
      entry.userId
    );

    await correct(reminder, WATERED_ON_WEDNESDAY);

    expect((await logOf(bed)).map(({ date }) => date)).toEqual([WEDNESDAY]);
    expect((await pendingOf(bed)).map(({ id }) => id)).toEqual([next.id]);
    expect(await primitivesOf(next)).toEqual(next.toPrimitives());
  });

  it('leaves only the species that the correction names', async () => {
    const bed = await storedBed();
    const [tomato, basil] = [await storedPlant(), await storedPlant()];
    const planned = await storedReminder(
      ReminderMother.forBed(bed.id, { userId: bed.userId, type: 'harvest' })
    );
    const { reminder } = await complete(planned, {
      type: 'harvest',
      date: THURSDAY,
      harvests: [{ plantId: tomato.id }, { plantId: basil.id }]
    });
    expect(await logOf(bed)).toHaveLength(2);

    await correct(reminder, {
      type: 'harvest',
      date: THURSDAY,
      harvests: [{ plantId: tomato.id, yieldGrams: 2000 }]
    });

    const log = await logOf(bed);
    expect(log).toMatchObject([
      { plantId: tomato.id, details: { yieldGrams: 2000 } }
    ]);
    expect((await primitivesOf(reminder))?.recordedEntryIds).toEqual(
      log.map(({ id }) => id)
    );
  });

  it('leaves everything as it was when the last write fails', async () => {
    const { bed, reminder } = await wateredBed();
    const before = await storedStateOf(bed);
    const failing = jest
      .spyOn(components.loggedWorkLedger, 'note')
      .mockRejectedValueOnce(new ForcedFailure());

    await expect(
      correct(reminder, WATERED_ON_WEDNESDAY)
    ).rejects.toBeInstanceOf(ForcedFailure);

    expect(failing).toHaveBeenCalledTimes(1);
    expect(before.reminders).toHaveLength(2);
    expect(before.entries).toHaveLength(1);
    expect(await storedStateOf(bed)).toEqual(before);
  });

  it('plans no other watering when older work is written by hand afterwards', async () => {
    const { bed, reminder, next } = await wateredBed();
    await dismissByPerson(next);
    const overdue = await storedReminder(
      ReminderMother.forBed(bed.id, {
        userId: bed.userId,
        scheduledDate: MONDAY
      })
    );
    await correct(reminder, WITH_TWENTY_LITERS);
    const byHand = CultivationLogEntryMother.forBed({
      userId: bed.userId,
      bedId: bed.id,
      date: WEDNESDAY,
      recordedAt: A_MINUTE_LATER
    });
    await components.cultivationLogEntryRepository.create(byHand);

    await workLogged.handle({
      eventId: uuidv7(),
      eventName: 'cultivation-log-entry.recorded',
      aggregateId: byHand.id,
      occurredAt: byHand.recordedAt.toISOString(),
      payload: { ownerId: byHand.userId }
    });

    expect((await primitivesOf(overdue))?.status).toBe('completed');
    expect(await pendingDays(bed)).toEqual([]);
  });

  it('lets only one of two at once through', async () => {
    const { bed, reminder } = await wateredBed();

    const outcomes = await Promise.allSettled([
      correct(reminder, WITH_TWENTY_LITERS),
      correct(reminder, WATERED_ON_WEDNESDAY)
    ]);

    expect(
      outcomes.flatMap((outcome) =>
        outcome.status === 'rejected' ? [outcome.reason as unknown] : []
      )
    ).toEqual([expect.any(DomainException)]);
    const log = await logOf(bed);
    expect(log).toHaveLength(1);
    expect(await primitivesOf(reminder)).toMatchObject({
      recordedEntryIds: [log[0]?.id],
      version: 2
    });
    expect(await pendingOf(bed)).toHaveLength(1);
  });

  it('announces nothing', async () => {
    const { reminder } = await wateredBed();
    const outbox = context.db.collection('outbox');
    const before = await outbox.countDocuments();

    await correct(reminder, WATERED_ON_WEDNESDAY);

    expect(await outbox.countDocuments()).toBe(before);
  });
});
