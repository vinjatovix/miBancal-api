import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { CultivationLogEntry } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CultivationLogType } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { LoggedWorkLedger } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import { LoggedWorkReader } from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import {
  LoggedWorkSettlement,
  type WateringContext
} from '../../../../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkSettlement.js';
import { NextWateringPlanner } from '../../../../../../src/Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { LaterWorkRule } from '../../../../../../src/Contexts/Agro/Reminders/domain/services/followUpDay.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { ProcessedEventsRepositoryFake } from '../../../../shared/__mocks__/ProcessedEventsRepositoryFake.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { PlantKnowledgeBuilder } from '../../../Plants/domain/mothers/PlantKnowledgeBuilder.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const WORK_DAY = '2026-12-10';
const A_WEEK_LATER = '2026-12-17';
const NOW = new Date('2026-12-10T18:20:05.000Z');

describe('LoggedWorkSettlement', () => {
  const ownerId = randomUserId();
  const bedId = randomBedId();

  let plantRepository: PlantRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let reminderRepository: ReminderRepositoryMock;
  let ledger: LoggedWorkLedger;
  let settlement: LoggedWorkSettlement;

  beforeEach(() => {
    const bedRepository = new BedRepositoryMock();
    bedRepository.addToStorage(
      BedFactory.create({ id: bedId, userId: ownerId })
    );
    plantRepository = new PlantRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    reminderRepository = new ReminderRepositoryMock();
    const clock = () => NOW;
    ledger = new LoggedWorkLedger({
      processedEventsRepository: new ProcessedEventsRepositoryFake(),
      clock
    });
    settlement = new LoggedWorkSettlement({
      loggedWorkLedger: ledger,
      nextWateringPlanner: new NextWateringPlanner({
        bedRepository,
        plantRepository,
        reminderRepository,
        loggedWorkLedger: ledger,
        clock
      })
    });
  });

  const logged = (type: CultivationLogType): CultivationLogEntry =>
    CultivationLogEntryMother.of(
      { type, scope: 'bed' },
      { userId: ownerId, bedId, date: WORK_DAY },
      'minimum'
    );

  const growsCropWateredWeekly = (): void => {
    const plant = PlantFactory.create({
      knowledge: PlantKnowledgeBuilder.wateredAs('weekly')
    });
    plantRepository.addToStorage(plant);
    plantInstanceRepository.addToStorage(
      PlantInstanceMother.create({ userId: ownerId, bedId, plantId: plant.id })
    );
  };

  const contextOf = async (
    entry: CultivationLogEntry,
    completed: readonly Reminder[]
  ): Promise<WateringContext> => ({
    work: await new LoggedWorkReader({
      plantInstanceRepository,
      reminderRepository
    }).read(entry, ownerId),
    groups: completed.map((reminder) => ({
      target: reminder.target,
      completed: [reminder]
    })),
    laterWork: []
  });

  const settle = (
    entry: CultivationLogEntry,
    wateringContext: () => Promise<WateringContext>
  ): Promise<Reminder[]> =>
    settlement.settle({
      entry,
      ownerId,
      laterWorkRule: LaterWorkRule.STOPS_ONCE_REACTED,
      wateringContext
    });

  const isDayNoted = (
    type: 'pruning' | 'watering',
    entry: CultivationLogEntry
  ): Promise<boolean> =>
    ledger.hasSameDayWorkFor(
      ReminderMother.forBed(bedId, { type }),
      [{ scope: 'bed', bedId }],
      entry.date
    );

  it('notes the day of a pruning without reading what a watering needs', async () => {
    const entry = logged('pruning');
    const wateringContext = vi.fn<() => Promise<WateringContext>>();

    expect(await settle(entry, wateringContext)).toEqual([]);

    expect(await isDayNoted('pruning', entry)).toBe(true);
    expect(wateringContext).not.toHaveBeenCalled();
  });

  it('plans the next watering of a completed one and notes its entry', async () => {
    growsCropWateredWeekly();
    const entry = logged('watering');
    const completed = ReminderMother.forBed(bedId, {
      userId: ownerId,
      scheduledDate: WORK_DAY
    });
    expect(await ledger.hasReactedTo(entry)).toBe(false);

    const planned = await settle(entry, () => contextOf(entry, [completed]));

    expect(
      planned.map(({ scheduledDate, cause }) => [
        scheduledDate.toString(),
        cause?.toPrimitives()
      ])
    ).toEqual([
      [A_WEEK_LATER, { kind: 'followUp', previousReminderId: completed.id }]
    ]);
    expect(await isDayNoted('watering', entry)).toBe(true);
    expect(await ledger.hasReactedTo(entry)).toBe(true);
  });

  it('notes the entry of a watering that plans nothing', async () => {
    const entry = logged('watering');
    expect(await ledger.hasReactedTo(entry)).toBe(false);

    expect(await settle(entry, () => contextOf(entry, []))).toEqual([]);

    expect(await isDayNoted('watering', entry)).toBe(true);
    expect(await ledger.hasReactedTo(entry)).toBe(true);
  });

  describe('only noting the work', () => {
    it('notes the day and the entry of a watering and plans nothing', async () => {
      growsCropWateredWeekly();
      const entry = logged('watering');
      expect(await ledger.hasReactedTo(entry)).toBe(false);

      await settlement.note(entry);

      expect(await isDayNoted('watering', entry)).toBe(true);
      expect(await ledger.hasReactedTo(entry)).toBe(true);
      reminderRepository.assertNothingCreated();
    });

    it('notes only the day of a pruning', async () => {
      const entry = logged('pruning');

      await settlement.note(entry);

      expect(await isDayNoted('pruning', entry)).toBe(true);
      expect(await ledger.hasReactedTo(entry)).toBe(false);
    });
  });
});
