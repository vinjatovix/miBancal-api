import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomCultivationLogEntryId } from '../../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderPrimitives.js';
import type { PlannedReminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderProps.js';
import type { ReminderType } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { SYSTEM_ACTOR } from '../../../../../../src/Contexts/Agro/Reminders/domain/systemActor.js';
import { DismissalReason } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/DismissalReason.js';
import { ReminderAnomalySlug } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderAnomalySlug.js';
import { ReminderNotes } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderNotes.js';
import { ReminderTarget } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderTarget.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { diffObjects } from '../../../../../../src/shared/domain/diff/diffObjects.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { invalidArgumentErrorsOf } from '../../../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';
import { ReminderMother } from '../mothers/ReminderMother.js';

const ACTOR = 'gardener';
const AT = new Date('2026-12-06T09:30:00.000Z');
const day = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'scheduledDate');
const reason = (value: string): DismissalReason =>
  DismissalReason.create(value);

const hasNoNull = (value: unknown): boolean =>
  value !== null &&
  (typeof value !== 'object' ||
    value instanceof Date ||
    Object.values(value).every(hasNoNull));

const changedPaths = (
  before: ReminderPrimitives,
  after: ReminderPrimitives
): string[] => {
  const diff = diffObjects(before, after);

  return [...Object.keys(diff.set), ...Object.keys(diff.unset)];
};

describe('Reminder', () => {
  describe('planning', () => {
    it('should start pending at version 0 with no resolution and audit data from the actor', () => {
      const reminder = Reminder.plan(
        {
          id: randomReminderId(),
          userId: randomUserId(),
          target: ReminderTarget.bed(randomBedId()),
          type: 'pruning',
          scheduledDate: day('2026-12-10')
        },
        ACTOR,
        AT
      );

      expect(reminder.status).toBe('pending');
      expect(reminder.version).toBe(0);
      expect(reminder.resolvedAt).toBeUndefined();
      expect(reminder.dismissedReason).toBeUndefined();
      expect(reminder.metadata.toPrimitives()).toEqual({
        createdAt: AT,
        createdBy: ACTOR,
        updatedAt: AT,
        updatedBy: ACTOR
      });
    });

    it('should keep the notes it is planned with', () => {
      const reminder = Reminder.plan(
        {
          id: randomReminderId(),
          userId: randomUserId(),
          target: ReminderTarget.bed(randomBedId()),
          type: 'watering',
          scheduledDate: day('2026-12-10'),
          notes: ReminderNotes.create(' deep soak ')
        },
        ACTOR,
        AT
      );

      expect(reminder.notes).toBe('deep soak');
    });
  });

  describe('the kinds of work and their targets', () => {
    const newTypes = [
      'weeding',
      'mulching',
      'staking',
      'soilPreparation',
      'thinning',
      'prickingOut',
      'sowing'
    ] as const;
    const planFor = (type: ReminderType, target: ReminderTarget): Reminder =>
      Reminder.plan(
        {
          id: randomReminderId(),
          userId: randomUserId(),
          target,
          type,
          scheduledDate: day('2026-12-10')
        },
        ACTOR,
        AT
      );
    const someCrops = (): ReminderTarget =>
      ReminderTarget.fromPrimitives({
        scope: 'crops',
        bedId: randomBedId(),
        plantInstanceIds: [randomPlantInstanceId(), randomPlantInstanceId()]
      });

    it.each(newTypes)('should plan a %s of a whole bed', (type) => {
      const reminder = planFor(type, ReminderTarget.bed(randomBedId()));

      expect(reminder.type).toBe(type);
      expect(reminder.target.scope).toBe('bed');
    });

    it.each(newTypes.filter((type) => type !== 'sowing'))(
      'should plan a %s of a set of crops',
      (type) => {
        const reminder = planFor(type, someCrops());

        expect(reminder.type).toBe(type);
        expect(reminder.target.scope).toBe('crops');
      }
    );

    it('should refuse a sowing of a set of crops', () => {
      expect(
        invalidArgumentErrorsOf(() => planFor('sowing', someCrops()))
      ).toHaveProperty('scope');
    });

    it('should refuse a stored sowing that names crops', () => {
      expect(
        invalidArgumentErrorsOf(() =>
          ReminderMother.pendingForCrop({ type: 'sowing' })
        )
      ).toHaveProperty('scope');
    });

    it('should refuse the change of a reminder with crops into a sowing', () => {
      const reminder = ReminderMother.pendingForCrop({ type: 'thinning' });

      expect(
        Object.keys(
          invalidArgumentErrorsOf(() => reminder.retype('sowing', ACTOR, AT))
        )
      ).toEqual(['type']);
      expect(reminder.type).toBe('thinning');
    });

    it('should change a reminder of a whole bed into a sowing', () => {
      const reminder = ReminderMother.ofType('soilPreparation');

      reminder.retype('sowing', ACTOR, AT);

      expect(reminder.type).toBe('sowing');
    });
  });

  describe('rebuilding from primitives', () => {
    it('should reject a pending reminder that carries a resolution time', () => {
      const rebuild = () =>
        Reminder.fromPrimitives(
          ReminderMother.bedPrimitives({ resolvedAt: AT })
        );

      expect(rebuild).toThrow(InvalidArgumentException);
    });

    it.each(['completed', 'dismissed'] as const)(
      'should reject a %s reminder without a resolution time',
      (status) => {
        const rebuild = () =>
          Reminder.fromPrimitives(ReminderMother.bedPrimitives({ status }));

        expect(rebuild).toThrow(InvalidArgumentException);
      }
    );

    it.each(['pending', 'completed'] as const)(
      'should reject a dismissal reason on a %s reminder',
      (status) => {
        const rebuild = () =>
          Reminder.fromPrimitives(
            ReminderMother.bedPrimitives({
              status,
              dismissedReason: 'rain',
              ...(status === 'completed' && { resolvedAt: AT })
            })
          );

        expect(rebuild).toThrow(InvalidArgumentException);
      }
    );

    it('should round-trip a crop reminder with every optional field', () => {
      const primitives = ReminderMother.cropPrimitives({
        status: 'dismissed',
        resolvedAt: AT,
        dismissedReason: 'it rained',
        notes: 'north side'
      });

      expect(Reminder.fromPrimitives(primitives).toPrimitives()).toEqual(
        primitives
      );
    });

    it('should never hold a null in its primitives', () => {
      const reminder = ReminderMother.withNotes('to clear');

      reminder.revise({ notes: null, status: 'dismissed' }, ACTOR, AT);

      expect(hasNoNull(reminder.toPrimitives())).toBe(true);
    });
  });

  describe('provenance and system fields', () => {
    const planned = (
      type: ReminderType,
      anomalySlug?: string
    ): PlannedReminder => ({
      id: randomReminderId(),
      userId: randomUserId(),
      target: ReminderTarget.bed(randomBedId()),
      type,
      scheduledDate: day('2026-12-10'),
      ...(anomalySlug !== undefined && {
        anomalySlug: ReminderAnomalySlug.create(anomalySlug)
      })
    });

    it('should plan a user reminder with no cause, deferral or resolution code', () => {
      const reminder = Reminder.plan(planned('watering'), ACTOR, AT);

      expect(reminder.origin).toBe('user');
      expect(reminder.cause).toBeUndefined();
      expect(reminder.deferral).toBeUndefined();
      expect(reminder.resolutionCode).toBeUndefined();
      expect(reminder.toPrimitives()).not.toHaveProperty('cause');
    });

    it('should plan a treatment linked to an anomaly', () => {
      const reminder = Reminder.plan(planned('treatment', 'aphid'), ACTOR, AT);

      expect(reminder.anomalySlug).toBe('aphid');
      expect(reminder.origin).toBe('user');
    });

    it('should reject an anomaly link on a reminder that is not a treatment', () => {
      const errors = invalidArgumentErrorsOf(() =>
        Reminder.plan(planned('watering', 'aphid'), ACTOR, AT)
      );

      expect(errors).toHaveProperty('anomalySlug');
    });

    it.each<[string, Partial<ReminderPrimitives>]>([
      [
        'a system follow-up',
        {
          origin: 'system',
          cause: { kind: 'followUp', previousReminderId: randomReminderId() }
        }
      ],
      [
        'a system anomaly risk',
        {
          origin: 'system',
          type: 'treatment',
          anomalySlug: 'aphid',
          cause: { kind: 'anomalyRisk', outlookEntry: 'emergenceWindow' }
        }
      ],
      [
        'a deferred reminder',
        { deferral: { originalDate: '2026-12-01', reason: 'rain' } }
      ],
      [
        'a reminder completed by the system',
        {
          status: 'completed',
          resolvedAt: AT,
          resolutionCode: 'actionLogged'
        }
      ],
      [
        'a reminder dismissed by the system',
        {
          status: 'dismissed',
          resolvedAt: AT,
          resolutionCode: 'bedEmptied',
          dismissedReason: 'the owner explains'
        }
      ]
    ])('should round-trip %s through its primitives', (_label, fields) => {
      const primitives = ReminderMother.bedPrimitives(fields);

      expect(Reminder.fromPrimitives(primitives).toPrimitives()).toEqual(
        primitives
      );
    });

    it.each<[string, Partial<ReminderPrimitives>, string]>([
      ['a system origin without a cause', { origin: 'system' }, 'cause'],
      [
        'a user origin with a cause',
        {
          origin: 'user',
          cause: { kind: 'followUp', previousReminderId: randomReminderId() }
        },
        'cause'
      ],
      [
        'an anomaly risk without a slug',
        {
          origin: 'system',
          type: 'treatment',
          cause: { kind: 'anomalyRisk', outlookEntry: 'emergenceWindow' }
        },
        'anomalySlug'
      ],
      [
        'an anomaly slug on a watering',
        { type: 'watering', anomalySlug: 'aphid' },
        'anomalySlug'
      ],
      [
        'the action logged code on a dismissed reminder',
        { status: 'dismissed', resolvedAt: AT, resolutionCode: 'actionLogged' },
        'resolutionCode'
      ],
      [
        'the action logged code on a pending reminder',
        { resolutionCode: 'actionLogged' },
        'resolutionCode'
      ],
      [
        'a dismissal code on a completed reminder',
        { status: 'completed', resolvedAt: AT, resolutionCode: 'bedRemoved' },
        'resolutionCode'
      ],
      [
        'a dismissal code on a pending reminder',
        { resolutionCode: 'riskSubsided' },
        'resolutionCode'
      ]
    ])('should reject %s', (_label, fields, field) => {
      const errors = invalidArgumentErrorsOf(() =>
        Reminder.fromPrimitives(ReminderMother.bedPrimitives(fields))
      );

      expect(errors).toHaveProperty(field);
    });
  });

  describe('state changes', () => {
    it('should stamp the resolution time when a pending reminder is completed', () => {
      const reminder = ReminderMother.pendingForBed();

      reminder.complete(ACTOR, AT);

      expect(reminder.status).toBe('completed');
      expect(reminder.resolvedAt).toEqual(AT);
      expect(reminder.dismissedReason).toBeUndefined();
    });

    it('should dismiss a pending reminder with a reason', () => {
      const reminder = ReminderMother.pendingForBed();

      reminder.dismiss(reason('it rained'), ACTOR, AT);

      expect(reminder.status).toBe('dismissed');
      expect(reminder.resolvedAt).toEqual(AT);
      expect(reminder.dismissedReason).toBe('it rained');
    });

    it('should dismiss a pending reminder without a reason', () => {
      const reminder = ReminderMother.pendingForBed();

      reminder.dismiss(undefined, ACTOR, AT);

      expect(reminder.status).toBe('dismissed');
      expect(reminder.dismissedReason).toBeUndefined();
    });

    it('should restamp the resolution time when a completed reminder is dismissed', () => {
      const reminder = ReminderMother.completed();

      reminder.dismiss(reason('not needed'), ACTOR, AT);

      expect(reminder.resolvedAt).toEqual(AT);
      expect(reminder.dismissedReason).toBe('not needed');
    });

    it('should restamp the resolution time and drop the reason when a dismissed reminder is completed', () => {
      const reminder = ReminderMother.dismissedWithReason('rain');

      reminder.complete(ACTOR, AT);

      expect(reminder.status).toBe('completed');
      expect(reminder.resolvedAt).toEqual(AT);
      expect(reminder.dismissedReason).toBeUndefined();
    });

    it.each([
      ['completed', () => ReminderMother.completed()],
      ['dismissed', () => ReminderMother.dismissedWithReason('rain')]
    ])(
      'should drop the resolution time and reason when a %s reminder is reopened',
      (_status, build) => {
        const reminder = build();

        reminder.reopen(ACTOR, AT);

        expect(reminder.status).toBe('pending');
        expect(reminder.resolvedAt).toBeUndefined();
        expect(reminder.dismissedReason).toBeUndefined();
      }
    );

    it.each([
      ['pending', () => ReminderMother.pendingForBed(), { status: 'pending' }],
      ['completed', () => ReminderMother.completed(), { status: 'completed' }],
      ['dismissed', () => ReminderMother.dismissed(), { status: 'dismissed' }]
    ] as const)(
      'should change nothing when a %s reminder is asked for the same state',
      (_status, build, changes) => {
        const reminder = build();
        const before = reminder.toPrimitives();

        reminder.revise(changes, ACTOR, AT);

        expect(changedPaths(before, reminder.toPrimitives())).toEqual([]);
      }
    );

    it('should change the dismissal reason while dismissed without touching the resolution time', () => {
      const reminder = ReminderMother.dismissedWithReason('rain');

      reminder.changeDismissalReason(reason('frost'), ACTOR, AT);

      expect(reminder.dismissedReason).toBe('frost');
      expect(reminder.resolvedAt).toEqual(ReminderMother.RESOLVED_AT);
    });

    it('should set a dismissal reason on a dismissed reminder that had none', () => {
      const reminder = ReminderMother.dismissed();

      reminder.changeDismissalReason(reason('frost'), ACTOR, AT);

      expect(reminder.dismissedReason).toBe('frost');
    });

    it('should remove the dismissal reason with null and keep the resolution time', () => {
      const reminder = ReminderMother.dismissedWithReason('rain');

      reminder.changeDismissalReason(null, ACTOR, AT);

      expect(reminder.dismissedReason).toBeUndefined();
      expect(reminder.resolvedAt).toEqual(ReminderMother.RESOLVED_AT);
    });

    it.each([
      ['pending', () => ReminderMother.pendingForBed()],
      ['completed', () => ReminderMother.completed()]
    ])(
      'should reject a dismissal reason on a %s reminder',
      (_status, build) => {
        const reminder = build();

        const change = () =>
          reminder.changeDismissalReason(reason('rain'), ACTOR, AT);

        expect(change).toThrow(DomainConflictException);
      }
    );

    it('should treat removing a reason that is not there as a no-op', () => {
      const reminder = ReminderMother.pendingForBed();
      const before = reminder.toPrimitives();

      reminder.changeDismissalReason(null, ACTOR, AT);

      expect(changedPaths(before, reminder.toPrimitives())).toEqual([]);
    });

    it('should change the reason when an already dismissed reminder is dismissed with one', () => {
      const reminder = ReminderMother.dismissedWithReason('rain');

      reminder.dismiss(reason('frost'), ACTOR, AT);

      expect(reminder.dismissedReason).toBe('frost');
      expect(reminder.resolvedAt).toEqual(ReminderMother.RESOLVED_AT);
    });

    it('should leave audit data untouched when nothing changes', () => {
      const reminder = ReminderMother.completed();
      const updatedAt = reminder.metadata.updatedAt;

      reminder.complete(ACTOR, AT);

      expect(reminder.metadata.updatedAt).toEqual(updatedAt);
    });

    it('should record the actor and instant of a change', () => {
      const reminder = ReminderMother.pendingForBed();

      reminder.complete(ACTOR, AT);

      expect(reminder.metadata.updatedAt).toEqual(AT);
      expect(reminder.metadata.updatedBy).toBe(ACTOR);
    });
  });

  describe('completing with the work recorded in the log', () => {
    const entryIds = [
      randomCultivationLogEntryId(),
      randomCultivationLogEntryId()
    ];
    const LATER = new Date('2026-12-07T09:30:00.000Z');

    const completedWithWork = (): Reminder => {
      const reminder = ReminderMother.pendingForBed();
      reminder.completeWithWork(entryIds, ACTOR, AT);

      return reminder;
    };

    it.each([
      ['pending', () => ReminderMother.pendingForBed()],
      ['dismissed', () => ReminderMother.dismissedWithReason('rain')],
      [
        'dismissed by the system',
        () => ReminderMother.dismissedBySystem('anomalyRecovered')
      ]
    ])(
      'should complete a %s reminder and keep its entries',
      (_label, build) => {
        const reminder = build();

        reminder.completeWithWork(entryIds, ACTOR, AT);

        const primitives = reminder.toPrimitives();
        expect(primitives).toMatchObject({
          status: 'completed',
          resolvedAt: AT,
          recordedEntryIds: entryIds,
          metadata: { updatedBy: ACTOR, updatedAt: AT }
        });
        expect(primitives).not.toHaveProperty('dismissedReason');
        expect(primitives).not.toHaveProperty('resolutionCode');
      }
    );

    it('should refuse a reminder already completed and leave it as it was', () => {
      const reminder = ReminderMother.completed();
      const before = reminder.toPrimitives();

      expect(() => {
        reminder.completeWithWork(entryIds, ACTOR, AT);
      }).toThrow(DomainConflictException);
      expect(reminder.toPrimitives()).toEqual(before);
    });

    it('should change nothing when it is completed again by its status', () => {
      const reminder = completedWithWork();
      const before = reminder.toPrimitives();

      reminder.revise({ status: 'completed' }, 'someone-else', LATER);

      expect(reminder.toPrimitives()).toEqual(before);
    });

    it('should keep no entries when it is completed by its status only', () => {
      const reminder = ReminderMother.pendingForBed();

      reminder.complete(ACTOR, AT);

      expect(reminder.toPrimitives()).not.toHaveProperty('recordedEntryIds');
    });

    it.each(['pending', 'dismissed'] as const)(
      'should forget its entries when it becomes %s',
      (status) => {
        const reminder = completedWithWork();

        reminder.revise({ status }, ACTOR, LATER);

        expect(reminder.status).toBe(status);
        expect(reminder.toPrimitives()).not.toHaveProperty('recordedEntryIds');
      }
    );

    it('should read a pending reminder without the entries left in it', () => {
      const reminder = ReminderMother.pendingForBed({
        recordedEntryIds: entryIds
      });

      expect(reminder.toPrimitives()).not.toHaveProperty('recordedEntryIds');
    });

    it.each([
      ['it is completed', ReminderMother.completed(), 'watering'],
      ['its type is another', ReminderMother.ofType('pruning'), 'watering']
    ] as const)(
      'should refuse to record its work when %s',
      (_label, reminder, type) => {
        expect(() => {
          reminder.assertAwaitsWork(type);
        }).toThrow(DomainConflictException);
      }
    );

    it.each([
      ReminderMother.ofType('pruning'),
      ReminderMother.dismissed({ type: 'pruning' })
    ])('should accept the work of its type while $status', (reminder) => {
      expect(() => {
        reminder.assertAwaitsWork('pruning');
      }).not.toThrow();
    });
  });

  describe('the record of its work', () => {
    const recordedEntryIds = [randomCultivationLogEntryId()];

    it('should accept a completion that recorded its work and name its entries', () => {
      const reminder = ReminderMother.pendingForBed();
      reminder.completeWithWork(recordedEntryIds, ACTOR, AT);

      expect(reminder.recordedEntryIds).toEqual(recordedEntryIds);
      expect(reminder.hasRecordedWork()).toBe(true);
      expect(() => {
        reminder.assertRecordedWork();
      }).not.toThrow();
    });

    it.each([
      ['pending', () => ReminderMother.pendingForBed()],
      ['dismissed', () => ReminderMother.dismissed()],
      ['completed by its status', () => ReminderMother.completed()],
      [
        'completed by the system with entries left by an earlier completion',
        () =>
          ReminderMother.completed({
            resolutionCode: 'actionLogged',
            recordedEntryIds
          })
      ]
    ])('should refuse a reminder %s', (_label, build) => {
      const reminder = build();

      expect(reminder.recordedEntryIds).toBeUndefined();
      expect(reminder.hasRecordedWork()).toBe(false);
      expect(() => {
        reminder.assertRecordedWork();
      }).toThrow(DomainConflictException);
    });
  });

  describe('correcting the work of its completion', () => {
    const before = [
      randomCultivationLogEntryId(),
      randomCultivationLogEntryId()
    ];
    const corrected = [randomCultivationLogEntryId()];
    const LATER = new Date('2026-12-07T09:30:00.000Z');

    const withoutRecordedWork: [string, () => Reminder][] = [
      ['completed by its status', () => ReminderMother.completed()],
      ['pending', () => ReminderMother.pendingForBed()],
      ['dismissed', () => ReminderMother.dismissed()]
    ];

    const completedWithWork = (): Reminder => {
      const reminder = ReminderMother.pendingForBed();
      reminder.completeWithWork(before, ACTOR, AT);

      return reminder;
    };

    it('should stay completed with its new entries, from the new instant', () => {
      const reminder = completedWithWork();

      reminder.correctWork(corrected, 'someone-else', LATER);

      expect(reminder.toPrimitives()).toMatchObject({
        status: 'completed',
        resolvedAt: LATER,
        recordedEntryIds: corrected,
        metadata: { updatedBy: 'someone-else', updatedAt: LATER }
      });
    });

    it.each(withoutRecordedWork)(
      'should refuse a reminder %s and leave it as it was',
      (_label, build) => {
        const reminder = build();
        const primitives = reminder.toPrimitives();

        expect(() => {
          reminder.correctWork(corrected, ACTOR, LATER);
        }).toThrow(DomainConflictException);
        expect(reminder.toPrimitives()).toEqual(primitives);
      }
    );

    it.each(withoutRecordedWork)(
      'should hold no work of its type while %s',
      (_label, build) => {
        expect(() => {
          build().assertRecordedWorkOf('watering');
        }).toThrow(DomainConflictException);
      }
    );

    it('should accept only the type of the work that it recorded', () => {
      const reminder = completedWithWork();

      expect(() => {
        reminder.assertRecordedWorkOf('watering');
      }).not.toThrow();
      expect(() => {
        reminder.assertRecordedWorkOf('pruning');
      }).toThrow(DomainConflictException);
    });

    it('should still refuse to be completed again with other work', () => {
      const reminder = completedWithWork();

      expect(() => {
        reminder.completeWithWork(corrected, ACTOR, LATER);
      }).toThrow(DomainConflictException);
      expect(reminder.recordedEntryIds).toEqual(before);
    });
  });

  describe('a plan of the system that nobody touched', () => {
    const [crop, otherCrop] = [
      randomPlantInstanceId(),
      randomPlantInstanceId()
    ];
    const [home, elsewhere] = [randomBedId(), randomBedId()];

    const planned = (): Reminder =>
      ReminderMother.systemFollowUp(randomReminderId());

    const plannedForCrops = (): Reminder =>
      ReminderMother.systemFollowUp(randomReminderId(), {
        bedId: home,
        plantInstanceIds: [crop, otherCrop]
      });

    const changeBySystem: [string, (reminder: Reminder) => Reminder[]][] = [
      [
        'shrunk',
        (reminder) => {
          reminder.releaseCrops([otherCrop], 'instanceRemoved', AT);
          return [];
        }
      ],
      [
        'deferred',
        (reminder) => {
          reminder.defer(day('2026-12-21'), 'rain', AT);
          return [];
        }
      ],
      [
        'divided between two beds',
        (reminder) => {
          const outcome = reminder.followCrops(
            [
              { id: crop, bedId: home, growing: true },
              { id: otherCrop, bedId: elsewhere, growing: true }
            ],
            SYSTEM_ACTOR,
            AT
          );
          return outcome.kind === 'moved' ? outcome.parts : [];
        }
      ]
    ];

    it('should be untouched when it is new', () => {
      expect(planned().isUntouchedPlan()).toBe(true);
    });

    it.each(changeBySystem)(
      'should stay untouched when the system leaves it %s',
      (_label, change) => {
        const reminder = plannedForCrops();

        const all = [reminder, ...change(reminder)];

        expect(all.map((one) => one.isUntouchedPlan())).toEqual(
          all.map(() => true)
        );
        expect(reminder.toPrimitives()).not.toHaveProperty('changedByPerson');
      }
    );

    it.each(changeBySystem)(
      'should stay touched when a person reschedules it and the system leaves it %s',
      (_label, change) => {
        const reminder = plannedForCrops();
        reminder.reschedule(day('2026-12-20'), ACTOR, AT);

        const all = [reminder, ...change(reminder)];

        expect(reminder.metadata.updatedBy).toBe(SYSTEM_ACTOR);
        expect(all.map((one) => one.isUntouchedPlan())).toEqual(
          all.map(() => false)
        );
      }
    );

    it.each<[string, (reminder: Reminder) => void]>([
      [
        'rescheduled',
        (reminder) => {
          reminder.reschedule(day('2026-12-20'), ACTOR, AT);
        }
      ],
      [
        'completed',
        (reminder) => {
          reminder.complete(ACTOR, AT);
        }
      ],
      [
        'dismissed',
        (reminder) => {
          reminder.dismiss(undefined, ACTOR, AT);
        }
      ],
      [
        'dismissed and reopened',
        (reminder) => {
          reminder.dismiss(undefined, ACTOR, AT);
          reminder.reopen(ACTOR, AT);
        }
      ]
    ])('should be touched once a person left it %s', (_label, change) => {
      const reminder = planned();

      change(reminder);

      expect(reminder.isUntouchedPlan()).toBe(false);
      expect(reminder.toPrimitives().changedByPerson).toBe(true);
    });

    it('should be touched when a person changed it without leaving the mark', () => {
      const { metadata, ...primitives } = planned().toPrimitives();

      const reminder = Reminder.fromPrimitives({
        ...primitives,
        metadata: { ...metadata, updatedBy: ACTOR }
      });

      expect(reminder.isUntouchedPlan()).toBe(false);
    });

    it('should not be a plan any more once the system completed it', () => {
      const reminder = planned();

      reminder.completeBySystem(AT);

      expect(reminder.isUntouchedPlan()).toBe(false);
    });

    it('should never be the plan of a person, which takes no mark', () => {
      const reminder = ReminderMother.pendingForBed();
      reminder.reschedule(day('2026-12-20'), ACTOR, AT);
      reminder.defer(day('2026-12-21'), 'rain', AT);

      expect(reminder.isUntouchedPlan()).toBe(false);
      expect(reminder.toPrimitives()).not.toHaveProperty('changedByPerson');
    });
  });

  describe('details', () => {
    it('should reschedule, retype and change notes while pending', () => {
      const reminder = ReminderMother.withNotes('old');

      reminder.reschedule(day('2026-12-20'), ACTOR, AT);
      reminder.retype('harvest', ACTOR, AT);
      reminder.changeNotes(ReminderNotes.create('new'), ACTOR, AT);

      expect(reminder.scheduledDate.toString()).toBe('2026-12-20');
      expect(reminder.type).toBe('harvest');
      expect(reminder.notes).toBe('new');
    });

    it('should mark the notes that someone other than the creator writes', () => {
      const reminder = ReminderMother.withNotes('old');

      reminder.changeNotes(ReminderNotes.create('new'), ACTOR, AT);

      expect(reminder.toPrimitives().notesByOther).toBe(true);
    });

    it.each([
      ['the creator writes them again', ReminderNotes.create('mine')],
      ['they are removed', null]
    ])('should drop that mark when %s', (_case, notes) => {
      const reminder = ReminderMother.withNotes('old', { notesByOther: true });

      reminder.changeNotes(notes, ReminderMother.ACTOR, AT);

      expect(reminder.toPrimitives()).not.toHaveProperty('notesByOther');
    });

    it('should keep that mark when another field changes', () => {
      const reminder = ReminderMother.withNotes('old', { notesByOther: true });

      reminder.reschedule(day('2026-12-20'), ReminderMother.ACTOR, AT);

      expect(reminder.toPrimitives().notesByOther).toBe(true);
    });

    it('should remove the notes with null', () => {
      const reminder = ReminderMother.withNotes('old');

      reminder.changeNotes(null, ACTOR, AT);

      expect(reminder.notes).toBeUndefined();
    });

    it.each([
      ['completed', () => ReminderMother.completed()],
      ['dismissed', () => ReminderMother.dismissed()]
    ])('should reject detail changes on a %s reminder', (_status, build) => {
      const reminder = build();

      expect(() => reminder.reschedule(day('2026-12-20'), ACTOR, AT)).toThrow(
        DomainConflictException
      );
      expect(() => reminder.retype('harvest', ACTOR, AT)).toThrow(
        DomainConflictException
      );
      expect(() => reminder.changeNotes(null, ACTOR, AT)).toThrow(
        DomainConflictException
      );
    });

    it('should produce no change when a detail keeps its value', () => {
      const reminder = ReminderMother.withNotes('same', { type: 'pruning' });
      const before = reminder.toPrimitives();

      reminder.revise(
        {
          scheduledDate: day(ReminderMother.DEFAULT_DAY),
          type: 'pruning',
          notes: ReminderNotes.create('same')
        },
        ACTOR,
        AT
      );

      expect(changedPaths(before, reminder.toPrimitives())).toEqual([]);
    });
  });

  describe('who created it', () => {
    it('should name only the person who planned it', () => {
      const reminder = ReminderMother.pendingForBed();

      expect(reminder.createdByPerson(ReminderMother.ACTOR)).toBe(true);
      expect(reminder.createdByPerson(ACTOR)).toBe(false);
    });

    it('should not take the system for a person with its name', () => {
      const reminder = ReminderMother.systemFollowUp(randomReminderId());

      expect(reminder.createdByPerson(SYSTEM_ACTOR)).toBe(false);
    });
  });

  describe('revising', () => {
    it('should reopen before applying details', () => {
      const reminder = ReminderMother.completed();

      reminder.revise(
        { status: 'pending', scheduledDate: day('2026-12-20') },
        ACTOR,
        AT
      );

      expect(reminder.status).toBe('pending');
      expect(reminder.scheduledDate.toString()).toBe('2026-12-20');
    });

    it('should apply details before completing', () => {
      const reminder = ReminderMother.pendingForBed();

      reminder.revise(
        { status: 'completed', scheduledDate: day('2026-12-06') },
        ACTOR,
        AT
      );

      expect(reminder.status).toBe('completed');
      expect(reminder.scheduledDate.toString()).toBe('2026-12-06');
      expect(reminder.resolvedAt).toEqual(AT);
    });

    it('should dismiss with the reason given in the same change', () => {
      const reminder = ReminderMother.pendingForBed();

      reminder.revise(
        { status: 'dismissed', dismissedReason: reason('rain') },
        ACTOR,
        AT
      );

      expect(reminder.status).toBe('dismissed');
      expect(reminder.dismissedReason).toBe('rain');
    });

    it('should reject details on a reminder that stays resolved', () => {
      const reminder = ReminderMother.completed();

      const revise = () =>
        reminder.revise({ status: 'completed', type: 'harvest' }, ACTOR, AT);

      expect(revise).toThrow(DomainConflictException);
    });

    it('should reject a reason alone on a pending reminder', () => {
      const reminder = ReminderMother.pendingForBed();

      const revise = () =>
        reminder.revise({ dismissedReason: reason('rain') }, ACTOR, AT);

      expect(revise).toThrow(DomainConflictException);
    });

    it('should accept reopening together with removing the reason', () => {
      const reminder = ReminderMother.dismissedWithReason('rain');

      reminder.revise({ status: 'pending', dismissedReason: null }, ACTOR, AT);

      expect(reminder.status).toBe('pending');
      expect(reminder.dismissedReason).toBeUndefined();
    });

    it('should dismiss and remove the reason in the same change', () => {
      const reminder = ReminderMother.completed();

      reminder.revise(
        { status: 'dismissed', dismissedReason: null },
        ACTOR,
        AT
      );

      expect(reminder.status).toBe('dismissed');
      expect(reminder.dismissedReason).toBeUndefined();
    });
  });

  describe('syncing the version', () => {
    it('should advance the version after a write and keep it when unchanged', () => {
      const reminder = ReminderMother.pendingForBed({ version: 3 });

      reminder.syncVersion('unchanged');
      const kept = reminder.version;
      reminder.syncVersion('written');

      expect(kept).toBe(3);
      expect(reminder.version).toBe(4);
    });
  });

  describe('dependsOnCrops', () => {
    it.each([
      ['watering', false],
      ['pruning', true],
      ['treatment', true],
      ['harvest', true],
      ['fertilization', false],
      ['rotation', false],
      ['transplant', false],
      ['weeding', false],
      ['mulching', false],
      ['staking', true],
      ['soilPreparation', false],
      ['thinning', true],
      ['prickingOut', false],
      ['sowing', false]
    ] as const)(
      'says whether %s needs a crop in the bed',
      (type, needsCrop) => {
        const reminder = ReminderMother.ofType(type);

        const result = reminder.dependsOnCrops();

        expect(result).toBe(needsCrop);
      }
    );
  });
});
