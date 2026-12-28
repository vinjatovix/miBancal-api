import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { Reminder } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../../../../../src/Contexts/Agro/Reminders/domain/entities/types/ReminderPrimitives.js';
import { randomReminderId } from '../../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { SYSTEM_ACTOR } from '../../../../../../src/Contexts/Agro/Reminders/domain/systemActor.js';
import type { CropView } from '../../../../../../src/Contexts/Agro/Reminders/domain/value-objects/ReminderTarget.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { ReminderMother } from '../mothers/ReminderMother.js';

const AT = new Date('2026-12-06T09:30:00.000Z');

const [HOME, OTHER] = [randomBedId(), randomBedId()];
const [STAYS, MOVED] = [randomPlantInstanceId(), randomPlantInstanceId()];

const HALF_MOVED: CropView[] = [
  { id: STAYS, bedId: HOME, growing: true },
  { id: MOVED, bedId: OTHER, growing: true }
];

const pendingFor = (
  overrides: Partial<ReminderPrimitives> = {}
): ReminderPrimitives => ({
  ...ReminderMother.cropPrimitives({
    bedId: HOME,
    plantInstanceIds: [STAYS, MOVED],
    version: 3
  }),
  ...overrides
});

const partsOf = (reminder: Reminder, actor = SYSTEM_ACTOR): Reminder[] => {
  const outcome = reminder.followCrops(HALF_MOVED, actor, AT);
  if (outcome.kind === 'unchanged') throw new Error('expected a move');

  return outcome.parts;
};

describe('a reminder that follows its crops', () => {
  it.each<[string, Partial<ReminderPrimitives>]>([
    ['without optional details', {}],
    [
      'with the notes that another person wrote',
      { notes: 'Slugs by night', notesByOther: true }
    ],
    [
      'of the system, against an anomaly',
      {
        type: 'treatment',
        anomalySlug: 'aphid',
        origin: 'system',
        cause: { kind: 'anomalyRisk', outlookEntry: 'weatherRisk' }
      }
    ],
    [
      'of the system, after another one',
      {
        origin: 'system',
        cause: { kind: 'followUp', previousReminderId: randomReminderId() }
      }
    ],
    [
      'that the system deferred',
      {
        deferral: ReminderMother.deferred(['2026-12-08']).toPrimitives()
          .deferral!
      }
    ]
  ])('copies a reminder %s to the part it separates', (_case, details) => {
    const stored = pendingFor(details);
    const reminder = Reminder.fromPrimitives(stored);

    const [part, ...others] = partsOf(reminder);

    expect(others).toEqual([]);
    const changed = {
      metadata: {
        ...stored.metadata,
        updatedAt: AT,
        updatedBy: SYSTEM_ACTOR
      }
    };
    expect(reminder.toPrimitives()).toStrictEqual({
      ...stored,
      ...changed,
      plantInstanceIds: [STAYS]
    });
    expect(part?.toPrimitives()).toStrictEqual({
      ...stored,
      ...changed,
      id: part?.id,
      bedId: OTHER,
      plantInstanceIds: [MOVED],
      version: 4
    });
    expect(part?.id).not.toBe(stored.id);
  });

  it('names in the original and in its parts the person who acted', () => {
    const reminder = Reminder.fromPrimitives(pendingFor());

    const [part] = partsOf(reminder, 'garden-owner');

    for (const changed of [reminder, part]) {
      expect(changed?.metadata.updatedBy).toBe('garden-owner');
      expect(changed?.metadata.createdBy).toBe(ReminderMother.ACTOR);
    }
  });

  it('gives the parts of a new reminder a version higher than zero', () => {
    const [part] = partsOf(Reminder.fromPrimitives(pendingFor({ version: 0 })));

    expect(part?.version).toBe(1);
  });

  it('says that nothing changed when its crops are where it is', () => {
    const stored = pendingFor();
    const reminder = Reminder.fromPrimitives(stored);

    const outcome = reminder.followCrops(
      [STAYS, MOVED].map((id) => ({ id, bedId: HOME, growing: true })),
      SYSTEM_ACTOR,
      AT
    );

    expect(outcome).toEqual({ kind: 'unchanged' });
    expect(reminder.toPrimitives()).toStrictEqual(stored);
  });

  it.each(['completed', 'dismissed'] as const)(
    'refuses to move a %s reminder',
    (status) => {
      const stored = pendingFor({
        status,
        resolvedAt: ReminderMother.RESOLVED_AT
      });
      const reminder = Reminder.fromPrimitives(stored);

      expect(() => reminder.followCrops(HALF_MOVED, SYSTEM_ACTOR, AT)).toThrow(
        DomainConflictException
      );
      expect(reminder.toPrimitives()).toStrictEqual(stored);
    }
  );
});
