import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { SystemPlannedReminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderProps.js';
import type { ReminderType } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { DISMISSAL_CODES } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ResolutionCode.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { SYSTEM_ACTOR } from '../../../../../../src/Contexts/Agro/Reminders/domain/systemActor.js';
import { ReminderAnomalySlug } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderAnomalySlug.js';
import { ReminderCause } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderCause.js';
import { ReminderTarget } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderTarget.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';
import { ReminderMother } from '../mothers/ReminderMother.js';

const AT = new Date('2026-12-06T05:00:00.000Z');
const day = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'scheduledDate');

const systemPlan = (
  cause: ReminderCause,
  type: ReminderType,
  anomalySlug?: string
): SystemPlannedReminder => ({
  id: randomReminderId(),
  userId: randomUserId(),
  target: ReminderTarget.bed(randomBedId()),
  type,
  scheduledDate: day('2026-12-10'),
  cause,
  ...(anomalySlug !== undefined && {
    anomalySlug: ReminderAnomalySlug.create(anomalySlug)
  })
});

const closedReminders = [
  ['completed', () => ReminderMother.completed()],
  ['dismissed', () => ReminderMother.dismissed()]
] as const;

describe('Reminder system operations', () => {
  describe('planning by the system', () => {
    it('should plan a pending follow-up at version 0 stamped by the system', () => {
      const previousReminderId = randomReminderId();
      const reminder = Reminder.planBySystem(
        systemPlan(ReminderCause.followUp(previousReminderId), 'watering'),
        AT
      );

      expect(reminder.status).toBe('pending');
      expect(reminder.version).toBe(0);
      expect(reminder.origin).toBe('system');
      expect(reminder.cause?.toPrimitives()).toEqual({
        kind: 'followUp',
        previousReminderId
      });
      expect(reminder.metadata.toPrimitives()).toEqual({
        createdAt: AT,
        createdBy: SYSTEM_ACTOR,
        updatedAt: AT,
        updatedBy: SYSTEM_ACTOR
      });
    });

    it('should plan a treatment for an anomaly risk with its slug', () => {
      const reminder = Reminder.planBySystem(
        systemPlan(
          ReminderCause.anomalyRisk('weatherRisk'),
          'treatment',
          'powdery-mildew'
        ),
        AT
      );

      expect(reminder.anomalySlug).toBe('powdery-mildew');
      expect(reminder.cause?.kind).toBe('anomalyRisk');
    });

    it('should reject an anomaly risk without a slug', () => {
      const errors = invalidArgumentErrorsOf(() =>
        Reminder.planBySystem(
          systemPlan(ReminderCause.anomalyRisk('emergenceWindow'), 'treatment'),
          AT
        )
      );

      expect(errors).toHaveProperty('anomalySlug');
    });

    it('should reject an anomaly slug on a reminder that is not a treatment', () => {
      const errors = invalidArgumentErrorsOf(() =>
        Reminder.planBySystem(
          systemPlan(
            ReminderCause.anomalyRisk('emergenceWindow'),
            'watering',
            'aphid'
          ),
          AT
        )
      );

      expect(errors).toHaveProperty('anomalySlug');
    });
  });

  describe('deferring', () => {
    it('should move the due day and remember the first day and the reason', () => {
      const reminder = ReminderMother.pendingForBed({
        scheduledDate: '2026-12-05'
      });

      reminder.defer(day('2026-12-07'), 'rain', AT);

      expect(reminder.scheduledDate.toString()).toBe('2026-12-07');
      expect(reminder.deferral?.toPrimitives()).toEqual({
        originalDate: '2026-12-05',
        reason: 'rain'
      });
      expect(reminder.metadata.updatedBy).toBe(SYSTEM_ACTOR);
    });

    it('should keep the first day on a second move', () => {
      const reminder = ReminderMother.pendingForBed({
        scheduledDate: '2026-12-05'
      });

      reminder.defer(day('2026-12-07'), 'rain', AT);
      reminder.defer(day('2026-12-09'), 'rain', AT);

      expect(reminder.scheduledDate.toString()).toBe('2026-12-09');
      expect(reminder.deferral?.originalDate.toString()).toBe('2026-12-05');
    });

    it('should change nothing when deferred to the same day', () => {
      const reminder = ReminderMother.pendingForBed();
      const before = reminder.toPrimitives();

      reminder.defer(day(ReminderMother.DEFAULT_DAY), 'rain', AT);

      expect(reminder.toPrimitives()).toEqual(before);
    });
  });

  describe('closing', () => {
    it('should complete a pending reminder with the action logged code', () => {
      const reminder = ReminderMother.pendingForBed();

      reminder.completeBySystem(AT);

      expect(reminder.status).toBe('completed');
      expect(reminder.resolvedAt).toEqual(AT);
      expect(reminder.resolutionCode).toBe('actionLogged');
      expect(reminder.metadata.updatedBy).toBe(SYSTEM_ACTOR);
    });

    it.each(DISMISSAL_CODES.map((code) => [code]))(
      'should dismiss a pending reminder with the %s code and no reason',
      (code) => {
        const reminder = ReminderMother.pendingForBed();

        reminder.dismissBySystem(code, AT);

        expect(reminder.status).toBe('dismissed');
        expect(reminder.resolvedAt).toEqual(AT);
        expect(reminder.resolutionCode).toBe(code);
        expect(reminder.dismissedReason).toBeUndefined();
      }
    );
  });

  describe('releasing crops', () => {
    const crops = (count: number): string[] =>
      Array.from({ length: count }, () => randomPlantInstanceId());

    it('should take the crops out of the set and keep it pending', () => {
      const [a, b, c] = [
        randomPlantInstanceId(),
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ];
      const reminder = ReminderMother.pendingForCrop({
        plantInstanceIds: [a, b, c],
        notes: 'north side'
      });
      const before = reminder.toPrimitives();

      const outcome = reminder.releaseCrops([b], 'instanceRemoved', AT);

      expect(outcome).toBe('shrunk');
      expect(reminder.toPrimitives()).toEqual({
        ...before,
        plantInstanceIds: [a, c],
        metadata: { ...before.metadata, updatedAt: AT, updatedBy: SYSTEM_ACTOR }
      });
    });

    it.each(['instanceRemoved', 'bedRemoved'] as const)(
      'should dismiss the reminder with %s when its last crops go, keeping them',
      (code) => {
        const ids = crops(2);
        const reminder = ReminderMother.pendingForCrop({
          plantInstanceIds: ids
        });

        const outcome = reminder.releaseCrops(ids, code, AT);

        expect(outcome).toBe('dismissed');
        expect(reminder.status).toBe('dismissed');
        expect(reminder.resolvedAt).toEqual(AT);
        expect(reminder.resolutionCode).toBe(code);
        expect(reminder.dismissedReason).toBeUndefined();
        expect(reminder.target.plantInstanceIds).toEqual(ids);
        expect(reminder.metadata.updatedBy).toBe(SYSTEM_ACTOR);
      }
    );

    it.each([
      ['a set without the crop', () => ReminderMother.pendingForCrop()],
      ['a bed reminder', () => ReminderMother.pendingForBed()]
    ])('should leave %s untouched', (_case, build) => {
      const reminder = build();
      const before = reminder.toPrimitives();

      const outcome = reminder.releaseCrops(crops(1), 'instanceRemoved', AT);

      expect(outcome).toBe('untouched');
      expect(reminder.toPrimitives()).toEqual(before);
    });
  });

  describe.each(closedReminders)('on a %s reminder', (_status, build) => {
    it.each([
      [
        'deferring',
        (reminder: Reminder) => reminder.defer(day('2026-12-20'), 'rain', AT)
      ],
      ['completing', (reminder: Reminder) => reminder.completeBySystem(AT)],
      [
        'dismissing',
        (reminder: Reminder) => reminder.dismissBySystem('riskSubsided', AT)
      ],
      [
        'releasing crops',
        (reminder: Reminder) =>
          reminder.releaseCrops([randomPlantInstanceId()], 'bedRemoved', AT)
      ]
    ])('should refuse %s and change nothing', (_action, act) => {
      const reminder = build();
      const before = reminder.toPrimitives();

      expect(() => act(reminder)).toThrow(DomainConflictException);
      expect(reminder.toPrimitives()).toEqual(before);
    });
  });
});
