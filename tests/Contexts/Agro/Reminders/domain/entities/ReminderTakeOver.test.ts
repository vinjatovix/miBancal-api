import type { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { DismissalReason } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/DismissalReason.js';
import { ReminderNotes } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderNotes.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { ReminderMother } from '../mothers/ReminderMother.js';

const ACTOR = 'gardener';
const AT = new Date('2026-12-08T09:00:00.000Z');
const day = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'scheduledDate');

const provenanceOf = (
  reminder: Reminder
): { origin: string; cause: unknown; anomalySlug: string | undefined } => ({
  origin: reminder.origin,
  cause: reminder.cause?.toPrimitives(),
  anomalySlug: reminder.anomalySlug
});

const systemTreatment = (): Reminder =>
  ReminderMother.systemAnomalyRisk('emergenceWindow', 'aphid');

describe('Reminder take over by the owner', () => {
  describe('on a pending system reminder', () => {
    it.each([
      [
        'moving the day',
        (reminder: Reminder) =>
          reminder.reschedule(day('2026-12-20'), ACTOR, AT)
      ],
      [
        'editing the notes',
        (reminder: Reminder) =>
          reminder.changeNotes(ReminderNotes.create('spray'), ACTOR, AT)
      ],
      ['completing', (reminder: Reminder) => reminder.complete(ACTOR, AT)],
      [
        'dismissing',
        (reminder: Reminder) => reminder.dismiss(undefined, ACTOR, AT)
      ]
    ])('should apply %s and keep who made it and why', (_action, act) => {
      const reminder = systemTreatment();
      const before = provenanceOf(reminder);

      act(reminder);

      expect(reminder.metadata.updatedBy).toBe(ACTOR);
      expect(provenanceOf(reminder)).toEqual(before);
    });

    it('should reopen and keep who made it and why', () => {
      const reminder = systemTreatment();
      const before = provenanceOf(reminder);
      reminder.complete(ACTOR, AT);

      reminder.reopen(ACTOR, AT);

      expect(reminder.status).toBe('pending');
      expect(provenanceOf(reminder)).toEqual(before);
    });
  });

  describe('changing the type', () => {
    it.each([
      [
        'a system reminder',
        () => ReminderMother.systemFollowUp(randomReminderId())
      ],
      [
        'a user treatment linked to an anomaly',
        () => ReminderMother.ofType('treatment', { anomalySlug: 'aphid' })
      ]
    ])(
      'should refuse another type on %s and change nothing',
      (_label, build) => {
        const reminder = build();
        const before = reminder.toPrimitives();

        expect(() => reminder.retype('pruning', ACTOR, AT)).toThrow(
          DomainConflictException
        );
        expect(reminder.toPrimitives()).toEqual(before);
      }
    );

    it('should accept the current type on a locked reminder without a change', () => {
      const reminder = systemTreatment();
      const before = reminder.toPrimitives();

      reminder.retype('treatment', ACTOR, AT);

      expect(reminder.toPrimitives()).toEqual(before);
    });

    it('should still retype an unlinked user reminder', () => {
      const reminder = ReminderMother.ofType('watering');

      reminder.retype('pruning', ACTOR, AT);

      expect(reminder.type).toBe('pruning');
    });

    it('should refuse even the current type once a locked reminder is resolved', () => {
      const reminder = systemTreatment();
      reminder.complete(ACTOR, AT);
      const before = reminder.toPrimitives();

      expect(() => reminder.retype('treatment', ACTOR, AT)).toThrow(
        DomainConflictException
      );
      expect(reminder.toPrimitives()).toEqual(before);
    });
  });

  describe('on a deferred reminder', () => {
    const deferred = (): Reminder =>
      ReminderMother.deferred(['2026-12-07'], { scheduledDate: '2026-12-05' });

    it('should remove the deferral when the owner moves it to another day', () => {
      const reminder = deferred();

      reminder.reschedule(day('2026-12-12'), ACTOR, AT);

      expect(reminder.deferral).toBeUndefined();
      expect(reminder.toPrimitives()).not.toHaveProperty('deferral');
    });

    it('should keep the deferral when the owner keeps the same day', () => {
      const reminder = deferred();

      reminder.reschedule(day('2026-12-07'), ACTOR, AT);

      expect(reminder.deferral?.originalDate.toString()).toBe('2026-12-05');
    });

    it.each([
      ['completing', (reminder: Reminder) => reminder.complete(ACTOR, AT)],
      [
        'dismissing',
        (reminder: Reminder) => reminder.dismiss(undefined, ACTOR, AT)
      ],
      [
        'completing and reopening',
        (reminder: Reminder) => {
          reminder.complete(ACTOR, AT);
          reminder.reopen(ACTOR, AT);
        }
      ]
    ])('should keep the deferral when %s', (_action, act) => {
      const reminder = deferred();

      act(reminder);

      expect(reminder.deferral?.toPrimitives()).toEqual({
        originalDate: '2026-12-05',
        reason: 'rain'
      });
    });
  });

  describe('on a reminder closed by the system', () => {
    it.each([
      [
        'reopening a completed one',
        () => ReminderMother.completedBySystem(),
        (reminder: Reminder) => reminder.reopen(ACTOR, AT)
      ],
      [
        'dismissing a completed one',
        () => ReminderMother.completedBySystem(),
        (reminder: Reminder) => reminder.dismiss(undefined, ACTOR, AT)
      ],
      [
        'completing a dismissed one',
        () => ReminderMother.dismissedBySystem('bedEmptied'),
        (reminder: Reminder) => reminder.complete(ACTOR, AT)
      ]
    ])('should remove the resolution code when %s', (_action, build, act) => {
      const reminder = build();

      act(reminder);

      expect(reminder.resolutionCode).toBeUndefined();
      expect(reminder.toPrimitives()).not.toHaveProperty('resolutionCode');
    });

    it.each([
      [
        'completing a completed one',
        () => ReminderMother.completedBySystem(),
        (reminder: Reminder) => reminder.complete(ACTOR, AT)
      ],
      [
        'dismissing a dismissed one',
        () => ReminderMother.dismissedBySystem('bedEmptied'),
        (reminder: Reminder) => reminder.dismiss(undefined, ACTOR, AT)
      ]
    ])('should keep the resolution code when %s', (_action, build, act) => {
      const reminder = build();
      const before = reminder.toPrimitives();

      act(reminder);

      expect(reminder.toPrimitives()).toEqual(before);
    });

    it('should store a reason on a dismissed one and keep its status and code', () => {
      const reminder = ReminderMother.dismissedBySystem('riskSubsided');

      reminder.changeDismissalReason(
        DismissalReason.create('the frost killed them'),
        ACTOR,
        AT
      );

      expect(reminder.status).toBe('dismissed');
      expect(reminder.dismissedReason).toBe('the frost killed them');
      expect(reminder.resolutionCode).toBe('riskSubsided');
    });

    it('should keep the code when dismissed again with a reason', () => {
      const reminder = ReminderMother.dismissedBySystem('riskSubsided');

      reminder.dismiss(DismissalReason.create('checked it'), ACTOR, AT);

      expect(reminder.resolutionCode).toBe('riskSubsided');
      expect(reminder.dismissedReason).toBe('checked it');
    });
  });
});
