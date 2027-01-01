import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import {
  CULTIVATION_LOG_TYPES,
  isAutomaticCropSetType
} from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { SystemPlannedReminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderProps.js';
import {
  REMINDER_TYPES,
  type ReminderType
} from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { DISMISSAL_CODES } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ResolutionCode.js';
import type { LoggedAction } from '../../../../../../src/Contexts/Agro/Reminders/domain/LoggedAction.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { SYSTEM_ACTOR } from '../../../../../../src/Contexts/Agro/Reminders/domain/systemActor.js';
import { DismissalReason } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/DismissalReason.js';
import { ReminderAnomalySlug } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderAnomalySlug.js';
import { ReminderCause } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderCause.js';
import { ReminderTarget } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderTarget.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';
import {
  CultivationLogEntryMother,
  type DetailLevel
} from '../../../CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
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

  describe('being planned before an instant', () => {
    it.each([
      ['one millisecond later', new Date(AT.getTime() + 1), true],
      ['the same instant', new Date(AT), false],
      ['an earlier instant', new Date(AT.getTime() - 1), false]
    ])('should compare strictly with %s', (_case, instant, expected) => {
      const reminder = ReminderMother.pendingForBed({ createdAt: AT });

      expect(reminder.wasPlannedBefore(instant)).toBe(expected);
    });
  });

  describe('being fulfilled by logged work', () => {
    const { ANOMALY_SLUG } = CultivationLogEntryMother;
    const treatment = (level: DetailLevel): LoggedAction =>
      CultivationLogEntryMother.of(
        { type: 'treatment', scope: 'bed' },
        {},
        level
      );

    it.each(REMINDER_TYPES)(
      'should accept for a %s reminder only work of its own type',
      (type) => {
        const reminder = ReminderMother.ofType(type);

        const fulfilling = CULTIVATION_LOG_TYPES.filter((logged) =>
          reminder.isFulfilledBy(
            CultivationLogEntryMother.of({
              type: logged,
              scope: isAutomaticCropSetType(logged) ? 'crops' : 'instance'
            })
          )
        );

        expect(fulfilling).toEqual(type === 'rotation' ? [] : [type]);
      }
    );

    it.each([
      ['the same anomaly', ANOMALY_SLUG, 'full', true],
      ['another anomaly', 'powdery-mildew', 'full', false],
      ['no anomaly', ANOMALY_SLUG, 'minimum', false]
    ] as const)(
      'should compare the anomaly it names when the work is against %s',
      (_case, anomalySlug, level, expected) => {
        const reminder = ReminderMother.ofType('treatment', { anomalySlug });

        expect(reminder.isFulfilledBy(treatment(level))).toBe(expected);
      }
    );

    it('should accept any treatment when the reminder names no anomaly', () => {
      const reminder = ReminderMother.ofType('treatment');

      expect(reminder.isFulfilledBy(treatment('full'))).toBe(true);
      expect(reminder.isFulfilledBy(treatment('minimum'))).toBe(true);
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

  describe('being closed by an entry of the log', () => {
    const entry = {
      id: randomCultivationLogEntryId(),
      recordedAt: new Date('2026-12-06T04:59:58.000Z')
    };
    const recordedAgain = { ...entry, recordedAt: AT };
    const completedByEntry = (): Reminder => {
      const reminder = ReminderMother.pendingForBed();
      reminder.completeBySystem(AT, entry);

      return reminder;
    };
    const dismissedByEntry = (): Reminder => {
      const reminder = ReminderMother.pendingForBed();
      reminder.dismissBySystem('anomalyRecovered', AT, entry);

      return reminder;
    };

    it.each([
      ['completed', completedByEntry],
      ['dismissed', dismissedByEntry]
    ])(
      'should tell the entry that left it %s from another with its id',
      (_status, build) => {
        const reminder = build();

        expect(reminder.toPrimitives().resolvedByEntry).toEqual(entry);
        expect(reminder.isClosedBy(entry)).toBe(true);
        expect(reminder.isClosedBy(recordedAgain)).toBe(false);
        expect(
          reminder.isClosedBy({ ...entry, id: randomCultivationLogEntryId() })
        ).toBe(false);
      }
    );

    it('should keep no entry when the system closes it for another reason', () => {
      const completed = ReminderMother.completedBySystem();
      const dismissed = ReminderMother.dismissedBySystem('bedRemoved');

      for (const reminder of [completed, dismissed]) {
        expect(reminder.toPrimitives()).not.toHaveProperty('resolvedByEntry');
        expect(reminder.isClosedBy(entry)).toBe(false);
      }
    });

    it.each<[string, () => Reminder, (reminder: Reminder) => void]>([
      [
        'reopens it',
        completedByEntry,
        (reminder) => {
          reminder.reopen('gardener', AT);
        }
      ],
      [
        'dismisses it',
        completedByEntry,
        (reminder) => {
          reminder.dismiss(undefined, 'gardener', AT);
        }
      ],
      [
        'completes it',
        dismissedByEntry,
        (reminder) => {
          reminder.complete('gardener', AT);
        }
      ],
      [
        'completes it with its work',
        dismissedByEntry,
        (reminder) => {
          reminder.completeWithWork(
            [randomCultivationLogEntryId()],
            'gardener',
            AT
          );
        }
      ]
    ])('should forget the entry when a person %s', (_change, build, change) => {
      const reminder = build();

      change(reminder);

      expect(reminder.toPrimitives()).not.toHaveProperty('resolvedByEntry');
      expect(reminder.isClosedBy(entry)).toBe(false);
    });

    it('should keep the entry when a person changes the reason of the dismissal', () => {
      const reminder = dismissedByEntry();

      reminder.changeDismissalReason(
        DismissalReason.create('No aphids left'),
        'gardener',
        AT
      );

      expect(reminder.isClosedBy(entry)).toBe(true);
    });

    it.each([
      ['pending', ReminderMother.bedPrimitives()],
      [
        'closed without a code of the system',
        ReminderMother.completed().toPrimitives()
      ],
      [
        'closed by the system for a reason that is no entry',
        ReminderMother.dismissedBySystem('bedRemoved').toPrimitives()
      ]
    ])('should ignore the entry left in one that is %s', (_state, stored) => {
      const reminder = Reminder.fromPrimitives({
        ...stored,
        resolvedByEntry: entry
      });

      expect(reminder.toPrimitives()).not.toHaveProperty('resolvedByEntry');
      expect(reminder.isClosedBy(entry)).toBe(false);
    });

    it.each([
      ['completed', completedByEntry],
      ['dismissed', dismissedByEntry]
    ])('should read back the entry that left it %s', (_status, build) => {
      const primitives = build().toPrimitives();

      expect(Reminder.fromPrimitives(primitives).toPrimitives()).toEqual(
        primitives
      );
    });

    it('should be closed by each entry of its own work', () => {
      const ids = [
        randomCultivationLogEntryId(),
        randomCultivationLogEntryId()
      ];
      const reminder = ReminderMother.pendingForBed();
      reminder.completeWithWork(ids, 'gardener', AT);

      expect(
        ids.map((id) => reminder.isClosedBy({ id, recordedAt: new Date(AT) }))
      ).toEqual([true, true]);
      expect(
        ids.map((id) =>
          reminder.isClosedBy({ id, recordedAt: entry.recordedAt })
        )
      ).toEqual([false, false]);
    });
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

  describe('settling crops', () => {
    it('should shrink to active crops when some crops are removed for thinning', () => {
      const [a, b, c] = [
        randomPlantInstanceId(),
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ];
      const reminder = ReminderMother.pendingForCrop({
        type: 'thinning',
        plantInstanceIds: [a, b, c]
      });

      const outcome = reminder.settleCrops(
        [
          { id: a },
          {
            id: b,
            removedAt: new Date('2026-12-08T10:00:00.000Z'),
            endReason: 'thinned'
          },
          {
            id: c,
            removedAt: new Date('2026-12-08T10:00:00.000Z'),
            endReason: 'dead'
          }
        ],
        AT
      );

      expect(outcome).toBe('shrunk');
      expect(reminder.status).toBe('pending');
      expect(reminder.target.plantInstanceIds).toEqual([a]);
    });

    it('should leave thinning untouched when target already matches the active crops', () => {
      const a = randomPlantInstanceId();
      const reminder = ReminderMother.pendingForCrop({
        type: 'thinning',
        plantInstanceIds: [a]
      });
      const before = reminder.toPrimitives();

      const outcome = reminder.settleCrops([{ id: a }], AT);

      expect(outcome).toBe('untouched');
      expect(reminder.toPrimitives()).toEqual(before);
    });

    it('should keep the last removed group when all crops are removed and at least one was thinned', () => {
      const [a, b, c] = [
        randomPlantInstanceId(),
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ];
      const reminder = ReminderMother.pendingForCrop({
        type: 'thinning',
        plantInstanceIds: [a, b, c]
      });

      const outcome = reminder.settleCrops(
        [
          {
            id: a,
            removedAt: new Date('2026-12-08T10:00:00.000Z'),
            endReason: 'dead'
          },
          {
            id: b,
            removedAt: new Date('2026-12-08T11:00:00.000Z'),
            endReason: 'thinned'
          },
          {
            id: c,
            removedAt: new Date('2026-12-08T11:00:00.000Z'),
            endReason: 'dead'
          }
        ],
        AT
      );

      expect(outcome).toBe('shrunk');
      expect(reminder.status).toBe('pending');
      expect(reminder.target.plantInstanceIds).toEqual([b, c]);
    });

    it('should leave thinning untouched when all crops are removed and target already matches the last thinned group', () => {
      const [b, c] = [randomPlantInstanceId(), randomPlantInstanceId()];
      const reminder = ReminderMother.pendingForCrop({
        type: 'thinning',
        plantInstanceIds: [b, c]
      });
      const before = reminder.toPrimitives();

      const outcome = reminder.settleCrops(
        [
          {
            id: b,
            removedAt: new Date('2026-12-08T11:00:00.000Z'),
            endReason: 'thinned'
          },
          {
            id: c,
            removedAt: new Date('2026-12-08T11:00:00.000Z'),
            endReason: 'dead'
          }
        ],
        AT
      );

      expect(outcome).toBe('untouched');
      expect(reminder.toPrimitives()).toEqual(before);
    });

    it('should dismiss thinning with instanceRemoved when all crops are removed and none of the last group was thinned', () => {
      const [a, b] = [randomPlantInstanceId(), randomPlantInstanceId()];
      const reminder = ReminderMother.pendingForCrop({
        type: 'thinning',
        plantInstanceIds: [a, b]
      });

      const outcome = reminder.settleCrops(
        [
          {
            id: a,
            removedAt: new Date('2026-12-08T10:00:00.000Z'),
            endReason: 'thinned'
          },
          {
            id: b,
            removedAt: new Date('2026-12-08T11:00:00.000Z'),
            endReason: 'harvested'
          }
        ],
        AT
      );

      expect(outcome).toBe('dismissed');
      expect(reminder.status).toBe('dismissed');
      expect(reminder.resolutionCode).toBe('instanceRemoved');
      expect(reminder.resolvedAt).toEqual(AT);
    });

    it('should dismiss thinning with instanceRemoved when all crops died', () => {
      const [a, b] = [randomPlantInstanceId(), randomPlantInstanceId()];
      const reminder = ReminderMother.pendingForCrop({
        type: 'thinning',
        plantInstanceIds: [a, b]
      });

      const outcome = reminder.settleCrops(
        [
          {
            id: a,
            removedAt: new Date('2026-12-08T10:00:00.000Z'),
            endReason: 'dead'
          },
          {
            id: b,
            removedAt: new Date('2026-12-08T10:00:00.000Z'),
            endReason: 'dead'
          }
        ],
        AT
      );

      expect(outcome).toBe('dismissed');
      expect(reminder.status).toBe('dismissed');
      expect(reminder.resolutionCode).toBe('instanceRemoved');
    });

    it('should shrink a non-thinning reminder to active crops when some crops are removed', () => {
      const [a, b] = [randomPlantInstanceId(), randomPlantInstanceId()];
      const reminder = ReminderMother.pendingForCrop({
        type: 'watering',
        plantInstanceIds: [a, b]
      });

      const outcome = reminder.settleCrops(
        [
          { id: a },
          {
            id: b,
            removedAt: new Date('2026-12-08T10:00:00.000Z'),
            endReason: 'thinned'
          }
        ],
        AT
      );

      expect(outcome).toBe('shrunk');
      expect(reminder.status).toBe('pending');
      expect(reminder.target.plantInstanceIds).toEqual([a]);
    });

    it('should dismiss a non-thinning reminder with instanceRemoved when all crops are removed even if thinned', () => {
      const a = randomPlantInstanceId();
      const reminder = ReminderMother.pendingForCrop({
        type: 'watering',
        plantInstanceIds: [a]
      });

      const outcome = reminder.settleCrops(
        [
          {
            id: a,
            removedAt: new Date('2026-12-08T10:00:00.000Z'),
            endReason: 'thinned'
          }
        ],
        AT
      );

      expect(outcome).toBe('dismissed');
      expect(reminder.status).toBe('dismissed');
      expect(reminder.resolutionCode).toBe('instanceRemoved');
    });

    it('should leave a bed reminder untouched', () => {
      const reminder = ReminderMother.pendingForBed({ type: 'thinning' });
      const before = reminder.toPrimitives();

      const outcome = reminder.settleCrops(
        [
          {
            id: randomPlantInstanceId(),
            removedAt: new Date('2026-12-08T10:00:00.000Z'),
            endReason: 'thinned'
          }
        ],
        AT
      );

      expect(outcome).toBe('untouched');
      expect(reminder.toPrimitives()).toEqual(before);
    });
  });

  describe('being a treatment against an anomaly', () => {
    it.each([
      ['a treatment that names it', 'treatment', 'aphids', true],
      ['a treatment that names another', 'treatment', 'mildew', false],
      ['a treatment that names none', 'treatment', undefined, false],
      ['other work', 'watering', undefined, false]
    ] as const)(
      'should answer for %s',
      (_case, type, anomalySlug, expected) => {
        const reminder = ReminderMother.ofType(type, {
          ...(anomalySlug !== undefined && { anomalySlug })
        });

        expect(reminder.isTreatmentAgainst('aphids')).toBe(expected);
      }
    );
  });

  describe('following up', () => {
    it('should plan the same work for the same owner, caused by this reminder and without its notes', () => {
      const previous = ReminderMother.withNotes('north side');
      const id = randomReminderId();
      const target = ReminderTarget.bed(randomBedId());

      const next = previous.followUp(
        { id, target, scheduledDate: day('2026-12-17') },
        AT
      );

      expect(next.toPrimitives()).toEqual({
        id,
        userId: previous.userId,
        ...target.toPrimitives(),
        type: previous.type,
        scheduledDate: '2026-12-17',
        status: 'pending',
        origin: 'system',
        cause: { kind: 'followUp', previousReminderId: previous.id },
        metadata: {
          createdAt: AT,
          createdBy: SYSTEM_ACTOR,
          updatedAt: AT,
          updatedBy: SYSTEM_ACTOR
        },
        version: 0
      });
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
      ],
      ['settling crops', (reminder: Reminder) => reminder.settleCrops([], AT)]
    ])('should refuse %s and change nothing', (_action, act) => {
      const reminder = build();
      const before = reminder.toPrimitives();

      expect(() => act(reminder)).toThrow(DomainConflictException);
      expect(reminder.toPrimitives()).toEqual(before);
    });
  });
});
