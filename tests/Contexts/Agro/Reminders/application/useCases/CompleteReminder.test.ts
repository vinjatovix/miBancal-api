import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { LogEntryComposer } from '../../../../../../src/Contexts/Agro/CultivationLogs/application/services/LogEntryComposer.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import { LoggedWorkLedger } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import { LoggedWorkReader } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import { LoggedWorkSettlement } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkSettlement.js';
import { NextWateringPlanner } from '../../../../../../src/Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import { PlannedWorkRecorder } from '../../../../../../src/Contexts/Agro/Reminders/application/services/PlannedWorkRecorder.js';
import {
  type CompletedReminder,
  CompleteReminder
} from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/CompleteReminder.js';
import type { WorkDone } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/interfaces/CompleteReminderInput.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { WORK_RECORDING_REMINDER_TYPES } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import {
  DomainConflictException,
  DomainForbiddenException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { ProcessedEventsRepositoryFake } from '../../../../shared/__mocks__/ProcessedEventsRepositoryFake.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { rejectedArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { AnomalyRepositoryMock } from '../../../Anomalies/__mocks__/AnomalyRepositoryMock.js';
import { AnomalyScenarios } from '../../../Anomalies/domain/mothers/AnomalyScenarios.js';
import { CultivationLogEntryRepositoryMock } from '../../../CultivationLogs/__mocks__/CultivationLogEntryRepositoryMock.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { GardenInputRepositoryMock } from '../../../GardenInputs/__mocks__/GardenInputRepositoryMock.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const MONDAY = '2026-12-07';
const TUESDAY = '2026-12-08';
const NOW = new Date('2026-12-12T18:20:00.000Z');
const RETIRED_ANOMALY = 'aphid';

describe('CompleteReminder', () => {
  let garden: SharedGarden;
  let reminders: ReminderRepositoryMock;
  let log: CultivationLogEntryRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let plant: Plant;
  let processedEvents: ProcessedEventsRepositoryFake;
  let unitOfWork: UnitOfWorkMock;
  let useCase: CompleteReminder;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    log = new CultivationLogEntryRepositoryMock();
    plantRepository = new PlantRepositoryMock();
    plant = PlantFactory.create();
    plantRepository.addToStorage(plant);
    const anomalyRepository = new AnomalyRepositoryMock();
    anomalyRepository.addToStorage(
      AnomalyScenarios.domainDeleted({ slug: RETIRED_ANOMALY })
    );
    processedEvents = new ProcessedEventsRepositoryFake();
    unitOfWork = new UnitOfWorkMock();
    const shared = {
      bedRepository: garden.bedRepository,
      locationRepository: garden.locationRepository,
      plantInstanceRepository: garden.plantInstanceRepository,
      gardenAccess: garden.gardenAccess,
      plantRepository,
      reminderRepository: reminders,
      clock: () => NOW
    };
    const loggedWorkLedger = new LoggedWorkLedger({
      processedEventsRepository: processedEvents,
      clock: shared.clock
    });
    useCase = new CompleteReminder({
      ...shared,
      plannedWorkRecorder: new PlannedWorkRecorder({
        ...shared,
        cultivationLogEntryRepository: log,
        logEntryComposer: new LogEntryComposer({
          ...shared,
          gardenInputRepository: new GardenInputRepositoryMock(),
          anomalyRepository
        }),
        loggedWorkReader: new LoggedWorkReader(shared),
        loggedWorkSettlement: new LoggedWorkSettlement({
          loggedWorkLedger,
          nextWateringPlanner: new NextWateringPlanner({
            ...shared,
            loggedWorkLedger
          })
        })
      }),
      unitOfWork
    });
  });

  const stored = (reminder: Reminder): Reminder => {
    reminders.addToStorage(reminder);

    return reminder;
  };

  const reminderOfBed = (overrides: ReminderOverrides = {}): Reminder =>
    stored(
      ReminderMother.forBed(garden.addBed(garden.shared).id, {
        userId: garden.owner.id,
        ...overrides
      })
    );

  const complete = (
    { id }: Reminder,
    done: WorkDone,
    { by = garden.owner, versions = [0] } = {}
  ): Promise<CompletedReminder> =>
    useCase.execute({ ...done, id, userId: by.id }, by.username, versions);

  const leastWorkOf = (
    type: (typeof WORK_RECORDING_REMINDER_TYPES)[number]
  ): WorkDone =>
    type === 'harvest'
      ? { type, date: MONDAY, harvests: [{ plantId: plant.id }] }
      : {
          type,
          date: MONDAY,
          details: CultivationLogEntryMother.detailsOf(type, 'minimum')
        };

  const expectNothingWritten = (): void => {
    reminders.assertUpdateNotCalled();
    reminders.assertNothingCreated();
    expect(log.stored()).toEqual([]);
    expect(processedEvents.claimed()).toEqual([]);
  };

  it.each(WORK_RECORDING_REMINDER_TYPES)(
    'completes a %s with its least data and records its entry',
    async (type) => {
      const pending = reminderOfBed({ type });

      const { reminder, entries, nextReminders } = await complete(
        pending,
        leastWorkOf(type)
      );

      expect(log.stored()).toEqual(entries);
      expect(entries.map((entry) => entry.type)).toEqual([type]);
      expect(entries[0]?.date.toString()).toBe(MONDAY);
      expect(entries[0]?.recordedAt).toEqual(NOW);
      expect(reminder.toPrimitives()).toMatchObject({
        status: 'completed',
        resolvedAt: NOW,
        recordedEntryIds: entries.map(({ id }) => id),
        version: 1
      });
      expect((await reminders.findOfAnyOwnerById(pending.id))?.status).toBe(
        'completed'
      );
      expect(nextReminders).toEqual([]);
    }
  );

  it('writes everything in one unit of work', async () => {
    await complete(reminderOfBed(), leastWorkOf('watering'));

    expect(unitOfWork.runCount).toBe(1);
  });

  it('refuses a version that is no longer the current one', async () => {
    const reminder = reminderOfBed({ version: 2 });

    await expect(
      complete(reminder, leastWorkOf('watering'), { versions: [1] })
    ).rejects.toBeInstanceOf(DomainStaleVersionException);
    expectNothingWritten();
  });

  it.each<[string, ReminderOverrides]>([
    [
      'already completed',
      { status: 'completed', resolvedAt: ReminderMother.RESOLVED_AT }
    ],
    ['of another type', { type: 'pruning' }]
  ])('refuses a reminder %s', async (_label, overrides) => {
    const reminder = reminderOfBed(overrides);

    await expect(
      complete(reminder, leastWorkOf('watering'))
    ).rejects.toBeInstanceOf(DomainConflictException);
    expectNothingWritten();
  });

  it('refuses a feeding without its product', async () => {
    const errors = await rejectedArgumentErrorsOf(
      complete(reminderOfBed({ type: 'fertilization' }), {
        type: 'fertilization',
        date: MONDAY,
        details: { method: 'soil' }
      })
    );

    expect(Object.keys(errors)).toEqual(['details.product']);
    expectNothingWritten();
  });

  it('names an anomaly retired after the treatment was planned', async () => {
    const reminder = reminderOfBed({
      type: 'treatment',
      anomalySlug: RETIRED_ANOMALY
    });

    const { entries } = await complete(reminder, {
      type: 'treatment',
      date: MONDAY,
      details: { target: 'pest', product: { name: 'Soap' } }
    });

    expect(entries.map(({ anomalySlug }) => anomalySlug)).toEqual([
      RETIRED_ANOMALY
    ]);
  });

  describe('a harvest of several species', () => {
    it('records one entry for each', async () => {
      const basil = PlantFactory.create();
      plantRepository.addToStorage(basil);

      const { reminder, entries } = await complete(
        reminderOfBed({ type: 'harvest' }),
        {
          type: 'harvest',
          date: MONDAY,
          harvests: [
            { plantId: plant.id, yieldGrams: 2000 },
            { plantId: basil.id }
          ]
        }
      );

      expect(
        entries.map(({ plantId, details }) => ({ plantId, details }))
      ).toEqual([
        { plantId: plant.id, details: { yieldGrams: 2000 } },
        { plantId: basil.id, details: undefined }
      ]);
      expect(reminder.toPrimitives().recordedEntryIds).toEqual(
        entries.map(({ id }) => id)
      );
    });

    it('names the species whose weight is refused', async () => {
      const basil = PlantFactory.create();
      plantRepository.addToStorage(basil);

      const errors = await rejectedArgumentErrorsOf(
        complete(reminderOfBed({ type: 'harvest' }), {
          type: 'harvest',
          date: MONDAY,
          harvests: [
            { plantId: plant.id },
            { plantId: basil.id, yieldGrams: 0 }
          ]
        })
      );

      expect(Object.keys(errors)).toEqual(['harvests.1.yieldGrams']);
      expectNothingWritten();
    });

    it('names the species that was retired from the catalog', async () => {
      const retired = PlantFactory.create({ deletedAt: NOW });
      plantRepository.addToStorage(retired);

      const errors = await rejectedArgumentErrorsOf(
        complete(reminderOfBed({ type: 'harvest' }), {
          type: 'harvest',
          date: MONDAY,
          harvests: [{ plantId: retired.id }, { plantId: plant.id }]
        })
      );

      expect(Object.keys(errors)).toEqual(['harvests.0.plantId']);
      expectNothingWritten();
    });
  });

  it('refuses the work of a bed deleted since', async () => {
    const reminder = stored(
      ReminderMother.forBed(garden.addDeletedBed(garden.shared).id, {
        userId: garden.owner.id
      })
    );

    await expect(
      complete(reminder, leastWorkOf('watering'))
    ).rejects.toBeInstanceOf(DomainNotFoundException);
    expectNothingWritten();
  });

  it('records a dismissed reminder as well', async () => {
    const { reminder, entries } = await complete(
      reminderOfBed({
        status: 'dismissed',
        resolvedAt: ReminderMother.RESOLVED_AT,
        dismissedReason: 'rain'
      }),
      leastWorkOf('watering')
    );

    expect(reminder.status).toBe('completed');
    expect(log.stored()).toEqual(entries);
    expect(entries).toHaveLength(1);
  });

  describe('completed by an editor', () => {
    it('records the work in the log of the owner, signed by the editor', async () => {
      const { reminder, entries } = await complete(
        reminderOfBed(),
        leastWorkOf('watering'),
        { by: garden.editor }
      );

      expect(
        entries.map(({ userId, recordedBy }) => ({ userId, recordedBy }))
      ).toEqual([
        { userId: garden.owner.id, recordedBy: garden.editor.username }
      ]);
      expect(reminder.metadata.updatedBy).toBe(garden.editor.username);
      expect(log.laterThanQueries).toEqual([
        { userId: garden.owner.id, type: 'watering', day: MONDAY }
      ]);
    });

    it('is refused when the crop stood on that day in a place closed to them', async () => {
      const bed = garden.addBed(garden.shared);
      const crop = garden.addMovedCrop(
        [garden.addBed(garden.unshared), bed],
        [TUESDAY]
      );
      const reminder = stored(
        ReminderMother.forCrop(bed.id, crop.id, { userId: garden.owner.id })
      );

      await expect(
        complete(reminder, leastWorkOf('watering'), { by: garden.editor })
      ).rejects.toBeInstanceOf(DomainNotFoundException);
      expectNothingWritten();
    });

    it('is refused also when that crop is of a species left out of the harvest', async () => {
      const bed = garden.addBed(garden.shared);
      const tomato = garden.addCrop(bed, { plantId: plant.id });
      const basil = garden.addMovedCrop(
        [garden.addBed(garden.unshared), bed],
        [TUESDAY]
      );
      const reminder = stored(
        ReminderMother.forCrops(bed.id, [tomato.id, basil.id], {
          userId: garden.owner.id,
          type: 'harvest'
        })
      );

      await expect(
        complete(reminder, leastWorkOf('harvest'), { by: garden.editor })
      ).rejects.toBeInstanceOf(DomainNotFoundException);
      expectNothingWritten();
    });

    describe('when the reminder was dismissed', () => {
      const dismissedFor = (bed: Bed, crop: PlantInstance): Reminder =>
        stored(
          ReminderMother.forCrop(bed.id, crop.id, {
            userId: garden.owner.id,
            status: 'dismissed',
            resolvedAt: ReminderMother.RESOLVED_AT
          })
        );

      it('is forbidden once its crop is in a place closed to them', async () => {
        const bed = garden.addBed(garden.shared);
        const crop = garden.addMovedCrop(
          [bed, garden.addBed(garden.unshared)],
          [TUESDAY]
        );

        await expect(
          complete(dismissedFor(bed, crop), leastWorkOf('watering'), {
            by: garden.editor
          })
        ).rejects.toBeInstanceOf(DomainForbiddenException);
        expectNothingWritten();
      });

      it('is forbidden when its crop leaves between the opening and the unit', async () => {
        const bed = garden.addBed(garden.shared);
        const hidden = garden.addBed(garden.unshared);
        const crop = garden.addCrop(bed);
        const reminder = dismissedFor(bed, crop);
        const run = unitOfWork.run.bind(unitOfWork);
        jest.spyOn(unitOfWork, 'run').mockImplementation((work) => {
          garden.plantInstanceRepository.addToStorage(
            PlantInstanceMother.create({
              id: crop.id,
              userId: crop.userId,
              bedId: hidden.id
            })
          );

          return run(work);
        });

        await expect(
          complete(reminder, leastWorkOf('watering'), { by: garden.editor })
        ).rejects.toBeInstanceOf(DomainForbiddenException);
        expectNothingWritten();
      });
    });
  });
});
