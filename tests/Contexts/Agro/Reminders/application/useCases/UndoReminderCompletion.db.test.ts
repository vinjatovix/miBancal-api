import { asClass, asValue } from 'awilix';

import { up as createProcessedEventsCollection } from '../../../../../../migrations/scripts/20261116120000-create-processed-events-collection.js';
import type { ContainerCradle } from '../../../../../../src/apps/agroApi/container.js';
import { MongoAnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyRepository.js';
import { createBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoCultivationLogEntryRepository } from '../../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { MongoGardenInputRepository } from '../../../../../../src/Contexts/Agro/GardenInputs/infrastructure/persistence/MongoGardenInputRepository.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import type { PlantRepository } from '../../../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import { PlantQueryMapper } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantRepository } from '../../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import {
  type CompletedReminder,
  CompleteReminder
} from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/CompleteReminder.js';
import type { WorkDone } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/interfaces/CompleteReminderInput.js';
import { UndoReminderCompletion } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/UndoReminderCompletion.js';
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
import { gardenAccessComponents } from '../../../LocationSharing/fixtures/gardenAccessComponents.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { PlantKnowledgeBuilder } from '../../../Plants/domain/mothers/PlantKnowledgeBuilder.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const ACTOR = 'gardener';
const THURSDAY = '2026-12-10';
const TODAY = '2026-12-12';
const WEEK_AFTER_THURSDAY = '2026-12-17';
const ANOTHER_DAY = '2026-12-20';
const NOW = new Date('2026-12-12T18:20:00.000Z');
const A_MINUTE_LATER = new Date('2026-12-12T18:21:00.000Z');
const WATERED_ON_THURSDAY: WorkDone = { type: 'watering', date: THURSDAY };

type Components = Omit<ContainerCradle, 'bedRepository' | 'plantRepository'> & {
  bedRepository: BedRepository;
  plantRepository: PlantRepository;
};

class ForcedFailure extends Error {}

const dayOf = (value: string): CalendarDate => CalendarDate.parse(value, 'day');

describe('UndoReminderCompletion on MongoDB', () => {
  let context: DbTestContext;
  let components: Components;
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
      undoReminderCompletion: asClass(UndoReminderCompletion).singleton()
    });
    components = context.container.cradle;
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

  const storedCrop = async (bed: Bed, plant: Plant): Promise<PlantInstance> => {
    const crop = PlantInstanceMother.create({
      userId: bed.userId,
      bedId: bed.id,
      plantId: plant.id
    });
    await components.plantInstanceRepository.save(crop);

    return crop;
  };

  const storedReminder = async (reminder: Reminder): Promise<Reminder> => {
    await components.reminderRepository.create(reminder);

    return reminder;
  };

  const complete = (
    { id, userId, version }: Reminder,
    done: WorkDone = WATERED_ON_THURSDAY
  ): Promise<CompletedReminder> =>
    components.completeReminder.execute({ ...done, id, userId }, ACTOR, [
      version
    ]);

  const undo = ({ id, userId, version }: Reminder): Promise<Reminder> =>
    components.undoReminderCompletion.execute({ id, userId, username: ACTOR }, [
      version
    ]);

  /** A bed with one crop watered weekly, whose watering was completed. */
  const wateredBed = async (overrides: ReminderOverrides = {}) => {
    const bed = await storedBed();
    const crop = await storedCrop(bed, await storedPlant());
    const planned = await storedReminder(
      ReminderMother.forBed(bed.id, {
        userId: bed.userId,
        scheduledDate: THURSDAY,
        ...overrides
      })
    );
    const { reminder, nextReminders } = await complete(planned);
    const [next] = nextReminders;
    expect(next?.scheduledDate.toString()).toBe(WEEK_AFTER_THURSDAY);

    return { bed, crop, reminder, next: next! };
  };

  /** Two crops of one bed watered together, and the next watering of both. */
  const wateredCrops = async () => {
    const bed = await storedBed();
    const plant = await storedPlant();
    const crops = [await storedCrop(bed, plant), await storedCrop(bed, plant)];
    const planned = await storedReminder(
      ReminderMother.forCrops(
        bed.id,
        crops.map(({ id }) => id),
        { userId: bed.userId, scheduledDate: THURSDAY }
      )
    );
    const { reminder, nextReminders } = await complete(planned);
    expect(nextReminders).toHaveLength(1);

    return { bed, crops, reminder, next: nextReminders[0]! };
  };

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

  const replaceCrop = async (
    crop: PlantInstance,
    changed: PlantInstance
  ): Promise<void> => {
    await components.plantInstanceRepository.updateWithDiff(
      crop.toPrimitives(),
      changed.toPrimitives()
    );
  };

  const moveToAnotherBed = async (
    crop: PlantInstance,
    from: Bed
  ): Promise<Bed> => {
    const { id, userId, plantId } = crop;
    const to = await storedBed(from.userId);
    await replaceCrop(
      crop,
      PlantInstanceMother.withTransplants(
        [createBedId(from.id), createBedId(to.id)],
        [TODAY],
        { id, userId, plantId }
      )
    );
    await components.unitOfWork.run(() =>
      components.cropMoveFollower.follow({
        ownerId: userId,
        crops: [{ id, toSeedbed: false }],
        on: dayOf(TODAY),
        at: now
      })
    );

    return to;
  };

  const allOf = ({ userId }: Bed): Promise<Reminder[]> =>
    components.reminderRepository.findAllOwnedBy(userId);

  const find = ({ id }: Reminder) =>
    components.reminderRepository.findOfAnyOwnerById(id);

  const followUpsOf = async (bed: Bed, { id }: Reminder): Promise<Reminder[]> =>
    (await allOf(bed)).filter(({ cause }) => {
      const followed = cause?.toPrimitives();

      return (
        followed?.kind === 'followUp' && followed.previousReminderId === id
      );
    });

  const logOf = ({ userId }: Bed) =>
    components.cultivationLogEntryRepository.findAllOwnedBy(userId);

  const storedStateOf = async (bed: Bed) => ({
    reminders: (await allOf(bed))
      .map((reminder) => reminder.toPrimitives())
      .sort((left, right) => left.id.localeCompare(right.id)),
    entries: (await logOf(bed)).map((entry) => entry.toPrimitives())
  });

  it('leaves the watering pending with its day and notes, without its entry or the next one', async () => {
    const { bed, reminder } = await wateredBed({ notes: 'Early in the day' });

    const undone = await undo(reminder);

    const reminders = await allOf(bed);
    expect(reminders.map((stored) => stored.toPrimitives())).toEqual([
      undone.toPrimitives()
    ]);
    const primitives = undone.toPrimitives();
    expect(primitives).toMatchObject({
      id: reminder.id,
      status: 'pending',
      scheduledDate: THURSDAY,
      notes: 'Early in the day',
      version: 2
    });
    expect(primitives).not.toHaveProperty('recordedEntryIds');
    expect(await logOf(bed)).toEqual([]);
  });

  it.each<[string, (reminder: Reminder) => void]>([
    [
      'moved to another day',
      (next) => {
        next.reschedule(dayOf(ANOTHER_DAY), ACTOR, NOW);
      }
    ],
    [
      'completed',
      (next) => {
        next.complete(ACTOR, NOW);
      }
    ],
    [
      'dismissed',
      (next) => {
        next.dismiss(undefined, ACTOR, NOW);
      }
    ]
  ])('keeps a next watering that a person %s', async (_label, change) => {
    const { bed, reminder, next } = await wateredBed();
    await changeByPerson(next, change);
    const before = (await find(next))?.toPrimitives();

    await undo(reminder);

    expect((await find(next))?.toPrimitives()).toEqual(before);
    expect(await logOf(bed)).toEqual([]);
  });

  it('keeps a next watering moved to another day by a person before a crop was transplanted', async () => {
    const { bed, crops, reminder, next } = await wateredCrops();
    await changeByPerson(next, (watering) => {
      watering.reschedule(dayOf(ANOTHER_DAY), ACTOR, NOW);
    });
    await moveToAnotherBed(crops[1]!, bed);

    await undo(reminder);

    const followUps = await followUpsOf(bed, reminder);
    expect(
      followUps.map(({ scheduledDate }) => scheduledDate.toString())
    ).toEqual([ANOTHER_DAY, ANOTHER_DAY]);
    expect(followUps.map(({ metadata }) => metadata.updatedBy)).toEqual([
      'system',
      'system'
    ]);
  });

  it('deletes both parts of a next watering divided by a move', async () => {
    const { bed, crops, reminder } = await wateredCrops();
    const otherBed = await moveToAnotherBed(crops[1]!, bed);
    expect(await followUpsOf(bed, reminder)).toHaveLength(2);

    await undo(reminder);

    expect(await followUpsOf(bed, reminder)).toEqual([]);
    const pending = await allOf(bed);
    expect(pending.map(({ status }) => status)).toEqual(['pending', 'pending']);
    expect(new Set(pending.map(({ target }) => target.bedId))).toEqual(
      new Set([bed.id, otherBed.id])
    );
  });

  it('deletes the entry of every species of a harvest', async () => {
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

    await undo(reminder);

    expect(await logOf(bed)).toEqual([]);
    expect((await find(reminder))?.status).toBe('pending');
  });

  it('leaves everything as it was when the last write fails', async () => {
    const { bed, reminder } = await wateredBed();
    const before = await storedStateOf(bed);
    const failing = jest
      .spyOn(components.reminderRepository, 'updateWithDiff')
      .mockRejectedValueOnce(new ForcedFailure());

    await expect(undo(reminder)).rejects.toBeInstanceOf(ForcedFailure);

    expect(failing).toHaveBeenCalledTimes(1);
    expect(before.reminders).toHaveLength(2);
    expect(before.entries).toHaveLength(1);
    expect(await storedStateOf(bed)).toEqual(before);
  });

  it('records and plans once when it is completed again for the same day', async () => {
    const { bed, reminder } = await wateredBed();
    const undone = await undo(reminder);
    now = A_MINUTE_LATER;

    const { entries } = await complete(undone);

    expect((await logOf(bed)).map(({ id }) => id)).toEqual(
      entries.map(({ id }) => id)
    );
    expect(
      (await followUpsOf(bed, reminder)).map(({ status, scheduledDate }) => ({
        status,
        day: scheduledDate.toString()
      }))
    ).toEqual([{ status: 'pending', day: WEEK_AFTER_THURSDAY }]);
  });

  it('lets only one of two at once through', async () => {
    const { bed, reminder } = await wateredBed();

    const outcomes = await Promise.allSettled([undo(reminder), undo(reminder)]);

    const refusals = outcomes.flatMap((outcome) =>
      outcome.status === 'rejected' ? [outcome.reason as unknown] : []
    );
    expect(refusals).toEqual([expect.any(DomainException)]);
    const reminders = await allOf(bed);
    expect(
      reminders.map(({ id, status, version }) => ({ id, status, version }))
    ).toEqual([{ id: reminder.id, status: 'pending', version: 2 }]);
    expect(await logOf(bed)).toEqual([]);
  });

  it('leaves pending a dismissed reminder that was completed with its work', async () => {
    const { bed, reminder } = await wateredBed({
      status: 'dismissed',
      resolvedAt: ReminderMother.RESOLVED_AT,
      dismissedReason: 'rain'
    });

    const undone = await undo(reminder);

    expect(undone.status).toBe('pending');
    expect(undone.dismissedReason).toBeUndefined();
    expect(await allOf(bed)).toHaveLength(1);
  });

  it('undoes the work of a bed deleted since', async () => {
    const { bed, reminder } = await wateredBed();
    await components.bedRepository.save(
      BedFactory.randomDeleted({
        id: bed.id,
        userId: bed.userId,
        locationId: null
      })
    );

    await undo(reminder);

    expect((await find(reminder))?.status).toBe('pending');
    expect(await logOf(bed)).toEqual([]);
  });

  it('undoes the work on crops removed since', async () => {
    const { bed, crops, reminder } = await wateredCrops();
    for (const crop of crops) {
      const { id, userId, plantId } = crop;
      await replaceCrop(
        crop,
        PlantInstanceMother.removedWith(CropEndReason.HARVESTED, undefined, {
          id,
          userId,
          plantId,
          bedId: createBedId(bed.id)
        })
      );
    }

    await undo(reminder);

    expect((await find(reminder))?.toPrimitives()).toMatchObject({
      status: 'pending',
      bedId: bed.id,
      plantInstanceIds: crops.map(({ id }) => id)
    });
    expect(await logOf(bed)).toEqual([]);
  });
});
