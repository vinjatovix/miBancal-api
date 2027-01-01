import { asClass, asValue } from 'awilix';
import { v7 as uuidv7 } from 'uuid';

import { up as createProcessedEventsCollection } from '../../../../../../migrations/scripts/20261116120000-create-processed-events-collection.js';
import type { ContainerCradle } from '../../../../../../src/apps/agroApi/container.js';
import { MongoAnomalyRepository } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyRepository.js';
import { createBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { DeleteCultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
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
import type { WorkDone } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/interfaces/CompleteReminderInput.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { MongoReminderRepository } from '../../../../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { UserMother } from '../../../../Auth/domain/mothers/UserMother.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import {
  CultivationLogEntryMother,
  type EntryKind,
  type EntryOverrides
} from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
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
const FRIDAY = '2026-12-11';
const WEEK_AFTER_THURSDAY = '2026-12-17';
const RECORDED_AT = new Date('2026-12-12T18:19:00.000Z');
const NOW = new Date('2026-12-12T18:20:00.000Z');
const BED_WATERING: EntryKind = { type: 'watering', scope: 'bed' };
const REOPEN = true;
const KEEP_CLOSED = false;

type Components = Omit<ContainerCradle, 'bedRepository' | 'plantRepository'> & {
  bedRepository: BedRepository;
  plantRepository: PlantRepository;
};

class ForcedFailure extends Error {}

describe('RemindersClosedByEntry on MongoDB', () => {
  let context: DbTestContext;
  let components: Components;
  let workLogged: UpdateRemindersOnWorkLoggedConsumer;

  beforeAll(async () => {
    context = await createDbTestContext({
      ...gardenAccessComponents(),
      clock: asValue(() => NOW),
      plantQueryMapper: asClass(PlantQueryMapper).singleton(),
      plantRepository: asClass(MongoPlantRepository).singleton(),
      gardenInputRepository: asClass(MongoGardenInputRepository).singleton(),
      anomalyRepository: asClass(MongoAnomalyRepository).singleton(),
      reminderRepository: asClass(MongoReminderRepository).singleton(),
      cultivationLogEntryRepository: asClass(
        MongoCultivationLogEntryRepository
      ).singleton(),
      completeReminder: asClass(CompleteReminder).singleton(),
      deleteCultivationLogEntry: asClass(DeleteCultivationLogEntry).singleton()
    });
    components = context.container.cradle;
    workLogged = new UpdateRemindersOnWorkLoggedConsumer(components);
    await createProcessedEventsCollection(context.db);
  });

  beforeEach(async () => {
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

  /** A bed with one crop that is watered weekly. */
  const weeklyBed = async (): Promise<{ bed: Bed; crop: PlantInstance }> => {
    const bed = await storedBed();
    const crop = PlantInstanceMother.create({
      userId: bed.userId,
      bedId: bed.id,
      plantId: (await storedPlant()).id
    });
    await components.plantInstanceRepository.save(crop);

    return { bed, crop };
  };

  const storedReminder = async (reminder: Reminder): Promise<Reminder> => {
    await components.reminderRepository.create(reminder);

    return reminder;
  };

  const plannedOn = (
    { id, userId }: Bed,
    overrides: ReminderOverrides = {}
  ): Promise<Reminder> =>
    storedReminder(
      ReminderMother.forBed(id, {
        userId,
        scheduledDate: THURSDAY,
        ...overrides
      })
    );

  const writtenByHand = async (
    { id: bedId, userId }: Bed,
    kind: EntryKind = BED_WATERING,
    overrides: EntryOverrides = {}
  ): Promise<CultivationLogEntry> => {
    const entry = CultivationLogEntryMother.of(kind, {
      userId,
      bedId,
      date: THURSDAY,
      recordedAt: RECORDED_AT,
      ...overrides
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

  const complete = (
    { id, userId, version }: Reminder,
    done: WorkDone
  ): Promise<CompletedReminder> =>
    components.completeReminder.execute({ ...done, id, userId }, ACTOR, [
      version
    ]);

  const deleteEntry = (
    { id, userId }: CultivationLogEntry,
    reopenReminders: boolean
  ): Promise<void> =>
    components.deleteCultivationLogEntry.execute({
      id,
      userId,
      username: ACTOR,
      reopenReminders
    });

  const agendaOf = async ({ userId }: Bed) =>
    (await components.reminderRepository.findAllOwnedBy(userId))
      .map(({ status, scheduledDate }) => ({
        status,
        day: scheduledDate.toString()
      }))
      .sort((one, other) => one.day.localeCompare(other.day));

  const logOf = ({ userId }: Bed) =>
    components.cultivationLogEntryRepository.findAllOwnedBy(userId);

  const storedStateOf = async (bed: Bed) => ({
    reminders: (await components.reminderRepository.findAllOwnedBy(bed.userId))
      .map((reminder) => reminder.toPrimitives())
      .sort((one, other) => one.id.localeCompare(other.id)),
    entries: (await logOf(bed)).map((entry) => entry.toPrimitives())
  });

  const PENDING_AGAIN = [{ status: 'pending', day: THURSDAY }];
  const DONE_WITH_ITS_NEXT = [
    { status: 'completed', day: THURSDAY },
    { status: 'pending', day: WEEK_AFTER_THURSDAY }
  ];

  const wateredByHand = async () => {
    const { bed, crop } = await weeklyBed();
    const reminder = await plannedOn(bed);
    const entry = await writtenByHand(bed);
    await reactTo(entry);
    expect(await agendaOf(bed)).toEqual(DONE_WITH_ITS_NEXT);

    return { bed, crop, reminder, entry };
  };

  it('leaves pending the watering closed by an entry, and deletes its next one', async () => {
    const { bed, reminder, entry } = await wateredByHand();

    await deleteEntry(entry, REOPEN);

    expect(await agendaOf(bed)).toEqual(PENDING_AGAIN);
    expect(await logOf(bed)).toEqual([]);
    const reopened = await components.reminderRepository.findOfAnyOwnerById(
      reminder.id
    );
    expect(reopened?.metadata.updatedBy).toBe(ACTOR);
  });

  it('keeps the watering completed, and its next one, without the choice', async () => {
    const { bed, entry } = await wateredByHand();
    const { reminders } = await storedStateOf(bed);

    await deleteEntry(entry, KEEP_CLOSED);

    expect(await storedStateOf(bed)).toEqual({ reminders, entries: [] });
  });

  it('gives the result of an undo for a watering completed with its work', async () => {
    const { bed } = await weeklyBed();
    const { entries } = await complete(await plannedOn(bed), {
      type: 'watering',
      date: THURSDAY
    });
    expect(await agendaOf(bed)).toEqual(DONE_WITH_ITS_NEXT);

    await deleteEntry(entries[0]!, REOPEN);

    expect(await agendaOf(bed)).toEqual(PENDING_AGAIN);
    expect(await logOf(bed)).toEqual([]);
  });

  it('keeps the tomatoes of a harvest whose basil is deleted', async () => {
    const bed = await storedBed();
    const [tomato, basil] = [await storedPlant(), await storedPlant()];
    const { entries } = await complete(
      await plannedOn(bed, { type: 'harvest' }),
      {
        type: 'harvest',
        date: THURSDAY,
        harvests: [{ plantId: tomato.id }, { plantId: basil.id }]
      }
    );
    const ofTheBasil = entries.find(({ plantId }) => plantId === basil.id)!;

    await deleteEntry(ofTheBasil, REOPEN);

    expect(await agendaOf(bed)).toEqual(PENDING_AGAIN);
    expect((await logOf(bed)).map(({ plantId }) => plantId)).toEqual([
      tomato.id
    ]);
  });

  it('brings back the 3 treatments that a recovery dismissed', async () => {
    const bed = await storedBed();
    const days = [THURSDAY, FRIDAY, WEEK_AFTER_THURSDAY];
    for (const scheduledDate of days) {
      await plannedOn(bed, {
        type: 'treatment',
        anomalySlug: CultivationLogEntryMother.ANOMALY_SLUG,
        scheduledDate
      });
    }
    const recovery = await writtenByHand(bed, {
      type: 'recovery',
      scope: 'bed'
    });
    await reactTo(recovery);
    expect(await agendaOf(bed)).toEqual(
      days.map((day) => ({ status: 'dismissed', day }))
    );

    await deleteEntry(recovery, REOPEN);

    expect(await agendaOf(bed)).toEqual(
      days.map((day) => ({ status: 'pending', day }))
    );
  });

  it('leaves the entry and the agenda as they were when the reopening fails', async () => {
    const { bed, entry } = await wateredByHand();
    const before = await storedStateOf(bed);
    const failing = jest
      .spyOn(components.reminderRepository, 'updateWithDiff')
      .mockRejectedValueOnce(new ForcedFailure());

    await expect(deleteEntry(entry, REOPEN)).rejects.toBeInstanceOf(
      ForcedFailure
    );

    expect(failing).toHaveBeenCalledTimes(1);
    expect(before.entries).toHaveLength(1);
    expect(await storedStateOf(bed)).toEqual(before);
  });

  it('changes nothing later when the entry is deleted before the reaction to it', async () => {
    const { bed } = await weeklyBed();
    await plannedOn(bed);
    const entry = await writtenByHand(bed);

    await deleteEntry(entry, REOPEN);
    const { reminders } = await storedStateOf(bed);
    await reactTo(entry);

    expect(await storedStateOf(bed)).toEqual({ reminders, entries: [] });
    expect(await agendaOf(bed)).toEqual(PENDING_AGAIN);
  });

  it('takes the reminder to the bed where its crop was moved since', async () => {
    const { bed, crop } = await weeklyBed();
    const { id, userId, plantId } = crop;
    const reminder = await storedReminder(
      ReminderMother.forCrop(createBedId(bed.id), id, {
        userId: bed.userId,
        scheduledDate: THURSDAY
      })
    );
    const entry = await writtenByHand(
      bed,
      { type: 'watering', scope: 'instance' },
      { plantInstanceId: id }
    );
    await reactTo(entry);
    const newBed = await storedBed(bed.userId);
    await components.plantInstanceRepository.updateWithDiff(
      crop.toPrimitives(),
      PlantInstanceMother.withTransplants(
        [createBedId(bed.id), createBedId(newBed.id)],
        [FRIDAY],
        { id, userId, plantId }
      ).toPrimitives()
    );

    await deleteEntry(entry, REOPEN);

    const reopened = await components.reminderRepository.findOfAnyOwnerById(
      reminder.id
    );
    expect(reopened?.toPrimitives()).toMatchObject({
      status: 'pending',
      bedId: newBed.id,
      plantInstanceIds: [id]
    });
    expect(await agendaOf(bed)).toEqual(PENDING_AGAIN);
  });
});
