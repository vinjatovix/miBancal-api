import {
  toListedReminderResponse,
  toReminderResponse
} from '../../../../../src/apps/agroApi/controllers/Reminders/reminderResponse.js';
import {
  listedReminderResponseSchema,
  reminderResponseSchema
} from '../../../../../src/apps/agroApi/controllers/Reminders/responseSchemas.js';
import { randomCultivationLogEntryId } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { randomLocationId } from '../../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import { randomPlantInstanceId } from '../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import type { Reminder } from '../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { randomReminderId } from '../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { ReminderMother } from '../../../../Contexts/Agro/Reminders/domain/mothers/ReminderMother.js';
import { throughJson } from '../../../../shared/utils/throughJson.js';

const asJson = (reminder: Reminder): Record<string, unknown> =>
  throughJson(toReminderResponse(reminder)) as Record<string, unknown>;

const holdsNull = (value: unknown): boolean => {
  if (value === null) return true;
  if (typeof value !== 'object') return false;

  return Object.values(value).some(holdsNull);
};

describe('toReminderResponse', () => {
  it('answers a bed reminder without crops', () => {
    const body = asJson(ReminderMother.pendingForBed());

    expect(body).toMatchObject({ scope: 'bed' });
    expect(body).not.toHaveProperty('plantInstanceIds');
    expect(body).not.toHaveProperty('plantInstanceId');
  });

  it('answers a crop reminder with its set of crops', () => {
    const reminder = ReminderMother.pendingForCrop({
      plantInstanceIds: [randomPlantInstanceId(), randomPlantInstanceId()]
    });

    expect(asJson(reminder)).toMatchObject({
      scope: 'crops',
      plantInstanceIds: reminder.target.plantInstanceIds
    });
  });

  it('answers a reminder closed by the removal of its crops with its last set', () => {
    const crop = randomPlantInstanceId();
    const reminder = ReminderMother.pendingForCrop({
      plantInstanceIds: [crop]
    });
    reminder.releaseCrops([crop], 'instanceRemoved', ReminderMother.SYSTEM_AT);

    expect(asJson(reminder)).toMatchObject({
      status: 'dismissed',
      resolutionCode: 'instanceRemoved',
      plantInstanceIds: [crop]
    });
  });

  it('answers a pending reminder without a resolution instant', () => {
    expect(asJson(ReminderMother.pendingForBed())).not.toHaveProperty(
      'resolvedAt'
    );
  });

  it('answers a dismissed reminder with its instant and reason', () => {
    const body = asJson(ReminderMother.dismissedWithReason('Rained all week'));

    expect(body).toMatchObject({
      status: 'dismissed',
      resolvedAt: ReminderMother.RESOLVED_AT.toISOString(),
      dismissedReason: 'Rained all week'
    });
  });

  it('does not tell that someone else wrote the notes', () => {
    const body = asJson(
      ReminderMother.withNotes('Use rain water', { notesByOther: true })
    );

    expect(body).toMatchObject({ notes: 'Use rain water' });
    expect(body).not.toHaveProperty('notesByOther');
  });

  it('does not tell which entries hold its work', () => {
    const body = asJson(
      ReminderMother.completed({
        recordedEntryIds: [randomCultivationLogEntryId()]
      })
    );

    expect(body).toMatchObject({ status: 'completed' });
    expect(body).not.toHaveProperty('recordedEntryIds');
  });

  it('does not tell that a person changed a plan of the system', () => {
    const reminder = ReminderMother.systemFollowUp(randomReminderId());
    reminder.complete(ReminderMother.ACTOR, ReminderMother.RESOLVED_AT);

    const body = asJson(reminder);

    expect(body).toMatchObject({ status: 'completed', origin: 'system' });
    expect(body).not.toHaveProperty('changedByPerson');
    expect(reminderResponseSchema.safeParse(body).success).toBe(true);
  });

  it('does not tell which entry of the log closed it', () => {
    const reminder = ReminderMother.pendingForBed();
    reminder.completeBySystem(ReminderMother.SYSTEM_AT, {
      id: randomCultivationLogEntryId(),
      recordedAt: ReminderMother.RESOLVED_AT
    });

    const body = asJson(reminder);

    expect(body).toMatchObject({ resolutionCode: 'actionLogged' });
    expect(body).not.toHaveProperty('resolvedByEntry');
    expect(reminderResponseSchema.safeParse(body).success).toBe(true);
  });

  it('nests the audit metadata as ISO instants and carries the version', () => {
    const reminder = ReminderMother.withNotes('Use rain water');
    const { metadata } = reminder.toPrimitives();

    expect(asJson(reminder)).toMatchObject({
      notes: 'Use rain water',
      metadata: {
        createdAt: metadata.createdAt.toISOString(),
        createdBy: metadata.createdBy,
        updatedAt: metadata.updatedAt.toISOString(),
        updatedBy: metadata.updatedBy
      },
      version: 0
    });
  });

  it.each([
    ['a pending bed reminder', ReminderMother.pendingForBed()],
    ['a pending crop reminder', ReminderMother.pendingForCrop()],
    ['a completed reminder', ReminderMother.completed()],
    ['a dismissed reminder', ReminderMother.dismissedWithReason('Too cold')],
    ['a system follow-up', ReminderMother.systemFollowUp(randomReminderId())],
    [
      'a system treatment for an anomaly risk',
      ReminderMother.systemAnomalyRisk('emergenceWindow', 'aphid')
    ],
    ['a deferred reminder', ReminderMother.deferred(['2026-12-09'])],
    ['a reminder completed by the system', ReminderMother.completedBySystem()],
    [
      'a reminder dismissed by the system',
      ReminderMother.dismissedBySystem('instanceRemoved')
    ]
  ])('answers %s that matches the published schema', (_label, reminder) => {
    const body = asJson(reminder);

    expect(holdsNull(body)).toBe(false);
    expect(reminderResponseSchema.safeParse(body).success).toBe(true);
  });

  it('answers a user reminder with its origin and no system fields', () => {
    const body = asJson(ReminderMother.pendingForBed());

    expect(body).toMatchObject({ origin: 'user' });
    expect(body).not.toHaveProperty('cause');
    expect(body).not.toHaveProperty('deferral');
    expect(body).not.toHaveProperty('resolutionCode');
  });

  it('answers a system treatment with its origin, cause and anomaly', () => {
    const body = asJson(
      ReminderMother.systemAnomalyRisk('weatherRisk', 'aphid')
    );

    expect(body).toMatchObject({
      origin: 'system',
      anomalySlug: 'aphid',
      cause: { kind: 'anomalyRisk', outlookEntry: 'weatherRisk' }
    });
  });

  it('answers a deferred reminder closed by the system with its deferral and code', () => {
    const reminder = ReminderMother.deferred(['2026-12-09'], {
      scheduledDate: '2026-12-06'
    });
    reminder.completeBySystem(ReminderMother.SYSTEM_AT);

    expect(asJson(reminder)).toMatchObject({
      deferral: { originalDate: '2026-12-06', reason: 'rain' },
      resolutionCode: 'actionLogged'
    });
  });

  it('rejects a response whose cause has an unknown kind', () => {
    const body = {
      ...asJson(ReminderMother.systemFollowUp(randomReminderId())),
      cause: { kind: 'weather' }
    };

    expect(reminderResponseSchema.safeParse(body).success).toBe(false);
  });

  it('rejects a response carrying an undeclared field', () => {
    const body = { ...asJson(ReminderMother.pendingForBed()), deletedAt: 'x' };

    expect(reminderResponseSchema.safeParse(body).success).toBe(false);
  });
});

describe('toListedReminderResponse', () => {
  it.each([
    ['with the location of its bed', { locationId: randomLocationId() }],
    ['without a location', {}]
  ])('answers the reminder marked as own or shared, %s', (_label, place) => {
    const reminder = ReminderMother.pendingForBed();
    const marks = { permission: 'editor' as const, ...place };

    const body = throughJson(toListedReminderResponse({ reminder, ...marks }));

    expect(body).toStrictEqual({ ...asJson(reminder), ...marks });
    expect(listedReminderResponseSchema.safeParse(body).success).toBe(true);
    expect(reminderResponseSchema.safeParse(body).success).toBe(false);
  });
});
