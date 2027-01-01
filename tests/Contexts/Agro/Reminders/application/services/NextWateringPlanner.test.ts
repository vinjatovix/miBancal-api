import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { completeAllBySystem } from '../../../../../../src/Contexts/Agro/Reminders/application/consumers/completeAllBySystem.js';
import { LoggedWorkLedger } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import { LoggedWorkReader } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import { NextWateringPlanner } from '../../../../../../src/Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { LaterWorkRule } from '../../../../../../src/Contexts/Agro/Reminders/domain/services/followUpDay.js';
import { remindersCompletedBy } from '../../../../../../src/Contexts/Agro/Reminders/domain/services/remindersCompletedBy.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { ProcessedEventsRepositoryFake } from '../../../../shared/__mocks__/ProcessedEventsRepositoryFake.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { PlantKnowledgeBuilder } from '../../../Plants/domain/mothers/PlantKnowledgeBuilder.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import {
  ReminderMother,
  type ReminderOverrides
} from '../../domain/mothers/ReminderMother.js';

const WORK_DAY = '2026-12-03';
const AFTER_WORK_DAY = '2026-12-04';
const A_WEEK_LATER = '2026-12-10';
const NOW = new Date('2026-12-10T18:21:00.000Z');
const EARLIER_ID = '00000000-0000-4000-8000-000000000001';
const LATER_ID = '00000000-0000-4000-8000-000000000002';

describe('NextWateringPlanner', () => {
  const ownerId = randomUserId();
  const bedId = randomBedId();
  const otherBedId = randomBedId();

  let bedRepository: BedRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let reminderRepository: ReminderRepositoryMock;
  let ledger: LoggedWorkLedger;
  let planner: NextWateringPlanner;

  beforeEach(() => {
    bedRepository = new BedRepositoryMock();
    plantRepository = new PlantRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    reminderRepository = new ReminderRepositoryMock();
    const clock = () => NOW;
    ledger = new LoggedWorkLedger({
      processedEventsRepository: new ProcessedEventsRepositoryFake(),
      clock
    });
    planner = new NextWateringPlanner({
      bedRepository,
      plantRepository,
      reminderRepository,
      loggedWorkLedger: ledger,
      clock
    });
    for (const id of [bedId, otherBedId]) {
      bedRepository.addToStorage(BedFactory.create({ id, userId: ownerId }));
    }
  });

  const plantWatered = (frequency: string, deletedAt?: Date): PlantId => {
    const plant = PlantFactory.create({
      knowledge: PlantKnowledgeBuilder.wateredAs(frequency),
      ...(deletedAt !== undefined && { deletedAt })
    });
    plantRepository.addToStorage(plant);

    return plant.id;
  };

  const grown = (crop: PlantInstance): PlantInstance => {
    plantInstanceRepository.addToStorage(crop);
    return crop;
  };

  const cropWatered = (frequency: string): PlantInstance =>
    grown(
      PlantInstanceMother.create({
        userId: ownerId,
        bedId,
        plantId: plantWatered(frequency)
      })
    );

  const movedCropWatered = (frequency: string): PlantInstance =>
    grown(
      PlantInstanceMother.withTransplants(
        [bedId, otherBedId],
        [AFTER_WORK_DAY],
        { userId: ownerId, plantId: plantWatered(frequency) }
      )
    );

  const deadCrop = (): PlantInstance =>
    grown(
      PlantInstanceMother.withGrowthStatus(CropGrowthStatus.DEAD, {
        userId: ownerId,
        bedId,
        plantId: plantWatered('daily')
      })
    );

  const stored = (reminder: Reminder): Reminder => {
    reminderRepository.addToStorage(reminder);
    return reminder;
  };

  const forBed = (overrides: ReminderOverrides = {}): Reminder =>
    stored(
      ReminderMother.forBed(bedId, {
        userId: ownerId,
        scheduledDate: WORK_DAY,
        ...overrides
      })
    );

  const forCrops = (
    crops: readonly PlantInstance[],
    overrides: ReminderOverrides = {}
  ): Reminder =>
    stored(
      ReminderMother.forCrops(
        bedId,
        crops.map(({ id }) => id),
        { userId: ownerId, scheduledDate: WORK_DAY, ...overrides }
      )
    );

  const watering = (overrides: EntryOverrides = {}): CultivationLogEntry =>
    CultivationLogEntryMother.forBed({
      userId: ownerId,
      bedId,
      date: WORK_DAY,
      ...overrides
    });

  const wateredBed = async (
    laterWork: readonly CultivationLogEntry[] = [],
    laterWorkRule: LaterWorkRule = LaterWorkRule.STOPS_ONCE_REACTED
  ): Promise<Reminder[]> => {
    const entry = watering();
    const work = await new LoggedWorkReader({
      plantInstanceRepository,
      reminderRepository
    }).read(entry, ownerId);
    const groups = remindersCompletedBy(entry.date, work.covered, () => false);
    await completeAllBySystem(
      groups.flatMap(({ completed }) => completed),
      NOW,
      reminderRepository
    );

    return planner.plan({
      entry,
      ownerId,
      work,
      groups,
      laterWork,
      laterWorkRule
    });
  };

  const planned = async (): Promise<Reminder[]> =>
    (await reminderRepository.findAllOwnedBy(ownerId)).filter(
      ({ origin }) => origin === 'system'
    );

  const expectStoredPlans = async (
    answered: readonly Reminder[],
    count: number
  ): Promise<void> => {
    expect(answered).toHaveLength(count);
    expect(answered.map((reminder) => reminder.toPrimitives())).toEqual(
      (await planned()).map((reminder) => reminder.toPrimitives())
    );
  };

  const plannedDays = async (): Promise<string[]> =>
    (await planned()).map(({ scheduledDate }) => scheduledDate.toString());

  const plannedSets = async (): Promise<unknown[]> =>
    (await planned()).map(({ target, scheduledDate }) => ({
      ...target.toPrimitives(),
      day: scheduledDate.toString()
    }));

  it('plans one reminder for the bed, counted from the day of the work', async () => {
    cropWatered('weekly');
    const previous = forBed({ scheduledDate: '2026-12-01' });

    await expectStoredPlans(await wateredBed(), 1);

    const [next, ...others] = await planned();
    expect(others).toEqual([]);
    expect(next?.toPrimitives()).toEqual({
      id: next?.id,
      userId: ownerId,
      scope: 'bed',
      bedId,
      type: 'watering',
      scheduledDate: A_WEEK_LATER,
      status: 'pending',
      origin: 'system',
      cause: { kind: 'followUp', previousReminderId: previous.id },
      metadata: {
        createdAt: NOW,
        createdBy: 'system',
        updatedAt: NOW,
        updatedBy: 'system'
      },
      version: 0
    });
  });

  it('follows a watering done before its reminder was due', async () => {
    cropWatered('weekly');
    const early = forBed({ scheduledDate: AFTER_WORK_DAY });

    await expectStoredPlans(await wateredBed(), 1);

    expect(
      (await planned()).map(({ cause, scheduledDate }) => [
        cause?.toPrimitives(),
        scheduledDate.toString()
      ])
    ).toEqual([
      [{ kind: 'followUp', previousReminderId: early.id }, A_WEEK_LATER]
    ]);
  });

  it('plans nothing when the watering completed nothing', async () => {
    cropWatered('weekly');

    await expectStoredPlans(await wateredBed(), 0);
    expect(await planned()).toEqual([]);
  });

  describe('the previous reminder', () => {
    it('is the completed one with the latest day', async () => {
      cropWatered('weekly');
      forBed({ scheduledDate: '2026-11-20' });
      const latest = forBed({ scheduledDate: '2026-12-02' });
      forBed({ scheduledDate: '2026-11-25' });

      await wateredBed();

      expect(
        (await planned()).map(({ cause }) => cause?.toPrimitives())
      ).toEqual([{ kind: 'followUp', previousReminderId: latest.id }]);
    });

    it('is chosen by id between two of the same day', async () => {
      cropWatered('weekly');
      forBed({ id: LATER_ID });
      forBed({ id: EARLIER_ID });

      await wateredBed();

      expect(
        (await planned()).map(({ cause }) => cause?.toPrimitives())
      ).toEqual([{ kind: 'followUp', previousReminderId: LATER_ID }]);
    });
  });

  describe('a watering already planned', () => {
    it.each([
      ['by the gardener', {}],
      [
        'after the work was recorded',
        { createdAt: new Date('2026-12-10T18:20:30.000Z') }
      ]
    ])('%s for a later day stops the plan', async (_case, overrides) => {
      cropWatered('weekly');
      forBed();
      forBed({ scheduledDate: '2026-12-30', ...overrides });

      await expectStoredPlans(await wateredBed(), 0);
    });

    it.each([
      ['for the day of the work', { scheduledDate: WORK_DAY }],
      [
        'that is already resolved',
        {
          scheduledDate: '2026-12-30',
          status: 'completed',
          resolvedAt: ReminderMother.RESOLVED_AT
        }
      ],
      ['of other work', { scheduledDate: '2026-12-30', type: 'pruning' }]
    ] as const)('%s does not stop it', async (_case, overrides) => {
      cropWatered('weekly');
      forBed();
      forBed({ createdAt: NOW, ...overrides });

      await expectStoredPlans(await wateredBed(), 1);
    });
  });

  describe('the interval', () => {
    it('is the shortest one of the crops that grow in the bed', async () => {
      cropWatered('weekly');
      cropWatered('regular');
      cropWatered('biweekly');
      deadCrop();
      movedCropWatered('daily');
      forBed();

      await wateredBed();

      expect(await plannedDays()).toEqual([A_WEEK_LATER]);
    });

    it('comes from the catalog also for a retired plant', async () => {
      grown(
        PlantInstanceMother.create({
          userId: ownerId,
          bedId,
          plantId: plantWatered('daily', new Date('2026-12-01'))
        })
      );
      forBed();

      await wateredBed();

      expect(await plannedDays()).toEqual([AFTER_WORK_DAY]);
    });

    it.each(['regular', 'none'])(
      'is missing for crops watered as "%s", so nothing is planned',
      async (frequency) => {
        cropWatered(frequency);
        forBed();

        await expectStoredPlans(await wateredBed(), 0);
      }
    );

    it('is missing for an empty bed, so nothing is planned', async () => {
      forBed();

      await expectStoredPlans(await wateredBed(), 0);
    });
  });

  it('plans nothing for a bed that was deleted', async () => {
    cropWatered('weekly');
    forBed();
    bedRepository.addToStorage(
      BedFactory.create({
        id: bedId,
        userId: ownerId,
        deleted: true,
        deletedAt: NOW
      })
    );

    await expectStoredPlans(await wateredBed(), 0);
  });

  describe('for a set of crops', () => {
    it('keeps only the crops that still grow', async () => {
      const [left, alsoLeft] = [cropWatered('weekly'), cropWatered('biweekly')];
      const ended = grown(
        PlantInstanceMother.removedWith(CropEndReason.DEAD, undefined, {
          userId: ownerId,
          bedId,
          plantId: plantWatered('daily'),
          endedAt: PlantInstanceMother.sownOn(AFTER_WORK_DAY)
        })
      );
      forCrops([left, deadCrop(), alsoLeft, ended]);

      await wateredBed();

      expect(await plannedSets()).toEqual([
        {
          scope: 'crops',
          bedId,
          plantInstanceIds: [left.id, alsoLeft.id],
          day: A_WEEK_LATER
        }
      ]);
    });

    it('plans nothing when none of them grows', async () => {
      forCrops([deadCrop()]);

      await expectStoredPlans(await wateredBed(), 0);
    });

    it('plans one per bed, each as often as its own crops need', async () => {
      const here = cropWatered('weekly');
      const moved = movedCropWatered('daily');
      forCrops([here, moved]);

      await wateredBed();

      expect(await plannedSets()).toEqual([
        {
          scope: 'crops',
          bedId,
          plantInstanceIds: [here.id],
          day: A_WEEK_LATER
        },
        {
          scope: 'crops',
          bedId: otherBedId,
          plantInstanceIds: [moved.id],
          day: AFTER_WORK_DAY
        }
      ]);
    });

    it('leaves out only the bed whose crops already have a later watering', async () => {
      const here = cropWatered('weekly');
      const moved = movedCropWatered('weekly');
      forCrops([here, moved]);
      forCrops([moved], { scheduledDate: '2026-12-30' });

      await wateredBed();

      expect(await plannedSets()).toEqual([
        {
          scope: 'crops',
          bedId,
          plantInstanceIds: [here.id],
          day: A_WEEK_LATER
        }
      ]);
    });

    it('plans nothing in any bed when the whole set already has a later watering', async () => {
      const crops = [cropWatered('weekly'), movedCropWatered('weekly')];
      forCrops(crops);
      forCrops(crops, { scheduledDate: '2026-12-30' });

      await expectStoredPlans(await wateredBed(), 0);
    });

    it('plans once for two sets that come down to the same crops', async () => {
      const left = cropWatered('weekly');
      forCrops([left, deadCrop()], { scheduledDate: '2026-12-01' });
      const latest = forCrops([deadCrop(), left], {
        scheduledDate: '2026-12-02'
      });

      await expectStoredPlans(await wateredBed(), 1);

      expect(
        (await planned()).map(({ cause }) => cause?.toPrimitives())
      ).toEqual([{ kind: 'followUp', previousReminderId: latest.id }]);
    });
  });

  describe('a later watering in the log', () => {
    it('gives the day to count from while the system has not reacted to it', async () => {
      cropWatered('weekly');
      forBed();

      await wateredBed([watering({ date: '2026-12-06' })]);

      expect(await plannedDays()).toEqual(['2026-12-13']);
    });

    it('stops the plan when the system already reacted to it', async () => {
      cropWatered('weekly');
      forBed();
      const later = watering({ date: '2026-12-06' });
      await ledger.note(later);

      await expectStoredPlans(await wateredBed([later]), 0);
    });

    it('does not count when it was done somewhere else', async () => {
      const hasReactedTo = jest.spyOn(ledger, 'hasReactedTo');
      cropWatered('weekly');
      forBed();

      await wateredBed([watering({ date: '2026-12-06', bedId: otherBedId })]);

      expect(await plannedDays()).toEqual([A_WEEK_LATER]);
      expect(hasReactedTo).not.toHaveBeenCalled();
    });

    it('does not count for the bed when it was done on only one of its crops', async () => {
      const crop = cropWatered('weekly');
      cropWatered('weekly');
      forBed();

      await wateredBed([
        CultivationLogEntryMother.of(
          { type: 'watering', scope: 'instance' },
          {
            userId: ownerId,
            bedId,
            plantInstanceId: crop.id,
            date: '2026-12-06'
          }
        )
      ]);

      expect(await plannedDays()).toEqual([A_WEEK_LATER]);
    });
  });

  describe('when a completion counts from the latest watering', () => {
    const completedBed = (
      laterWork: readonly CultivationLogEntry[] = []
    ): Promise<Reminder[]> =>
      wateredBed(laterWork, LaterWorkRule.COUNTS_FROM_LATEST);

    it('plans from a later day that the system already reacted to', async () => {
      cropWatered('weekly');
      forBed();
      const later = watering({ date: '2026-12-06' });
      await ledger.note(later);

      await expectStoredPlans(await completedBed([later]), 1);

      expect(await plannedDays()).toEqual(['2026-12-13']);
    });

    it('takes the latest of two later waterings', async () => {
      cropWatered('weekly');
      forBed();
      const latest = watering({ date: '2026-12-08' });
      const later = watering({ date: '2026-12-06' });
      await ledger.note(latest);

      await expectStoredPlans(await completedBed([latest, later]), 1);

      expect(await plannedDays()).toEqual(['2026-12-15']);
    });

    it('plans nothing when another watering is pending after the work', async () => {
      cropWatered('weekly');
      forBed();
      forBed({ scheduledDate: '2026-12-30' });
      const later = watering({ date: '2026-12-06' });
      await ledger.note(later);

      expect(await completedBed([later])).toEqual([]);
      expect(await planned()).toEqual([]);
    });
  });
});
