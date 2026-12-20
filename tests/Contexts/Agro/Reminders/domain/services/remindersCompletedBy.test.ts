import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { remindersCompletedBy } from '../../../../../../src/Contexts/Agro/Reminders/domain/services/remindersCompletedBy.js';
import { CultivationLogEntryMother } from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { ReminderMother } from '../mothers/ReminderMother.js';

const EARLIER_ID = '00000000-0000-4000-8000-000000000001';
const LATER_ID = '00000000-0000-4000-8000-000000000002';

const bedId = randomBedId();
const work = CultivationLogEntryMother.forBed({ bedId, date: '2026-12-10' });

const dueOn = (scheduledDate: string, id?: string): Reminder =>
  ReminderMother.forBed(bedId, {
    scheduledDate,
    ...(id !== undefined && { id })
  });

const completedIds = (
  covered: readonly Reminder[],
  served: readonly Reminder[] = []
): string[][] =>
  remindersCompletedBy(work, covered, (reminder) =>
    served.includes(reminder)
  ).map(({ completed }) => completed.map(({ id }) => id));

describe('the reminders that logged work completes', () => {
  it.each([
    ['the day of the work', '2026-12-10', true],
    ['the next day', '2026-12-11', true],
    ['7 days later', '2026-12-17', true],
    ['8 days later', '2026-12-18', false]
  ])('for one due on %s', (_case, scheduledDate, isCompleted) => {
    const reminder = dueOn(scheduledDate);

    expect(completedIds([reminder])).toEqual(
      isCompleted ? [[reminder.id]] : []
    );
  });

  it('are all the ones due until that day, and none due later', () => {
    const due = [dueOn('2026-11-01'), dueOn('2026-12-09'), dueOn('2026-12-10')];

    expect(completedIds([dueOn('2026-12-11'), ...due])).toEqual([
      due.map(({ id }) => id)
    ]);
  });

  it('is only the first one when none is due yet', () => {
    const next = dueOn('2026-12-12');

    expect(
      completedIds([dueOn('2026-12-14'), next, dueOn('2026-12-13')])
    ).toEqual([[next.id]]);
  });

  it('is the one with the first id of two due on the same future day', () => {
    expect(
      completedIds([
        dueOn('2026-12-12', LATER_ID),
        dueOn('2026-12-12', EARLIER_ID)
      ])
    ).toEqual([[EARLIER_ID]]);
  });

  it('are chosen for each bed or set of crops on its own', () => {
    const crops = [randomPlantInstanceId(), randomPlantInstanceId()];
    const bedDue = dueOn('2026-12-10');
    const setNext = ReminderMother.forCrops(bedId, crops, {
      scheduledDate: '2026-12-12'
    });
    const sameSetLater = ReminderMother.forCrops(
      randomBedId(),
      [...crops].reverse(),
      { scheduledDate: '2026-12-13' }
    );

    const groups = remindersCompletedBy(
      work,
      [bedDue, sameSetLater, setNext],
      () => false
    );

    expect(
      groups.map(({ target, completed }) => [
        target.scope,
        completed.map(({ id }) => id)
      ])
    ).toEqual([
      ['bed', [bedDue.id]],
      ['crops', [setNext.id]]
    ]);
  });

  describe('when other work already serves a future one', () => {
    it('are none if it is the only one', () => {
      const served = dueOn('2026-12-12');

      expect(completedIds([served], [served])).toEqual([]);
    });

    it('are still the ones due until that day', () => {
      const served = dueOn('2026-12-12');
      const overdue = dueOn('2026-12-05');

      expect(completedIds([served, overdue], [served])).toEqual([[overdue.id]]);
    });

    it('is the next future one that is not served', () => {
      const served = dueOn('2026-12-12');
      const notServed = dueOn('2026-12-14');

      expect(completedIds([served, notServed], [served])).toEqual([
        [notServed.id]
      ]);
    });
  });

  it('are none when nothing is covered', () => {
    expect(completedIds([])).toEqual([]);
  });
});
