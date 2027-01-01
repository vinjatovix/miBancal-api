import { randomCultivationLogEntryId } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { randomPlantInstanceId } from '../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { randomReminderId } from '../../../../../src/Contexts/Agro/Reminders/domain/ReminderId.js';
import { reminderPersistenceMapper } from '../../../../../src/Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { ReminderMother } from '../domain/mothers/ReminderMother.js';

describe('reminderPersistenceMapper', () => {
  it('should store every identifier as a UUID binary', () => {
    const plantInstanceId = randomPlantInstanceId();
    const reminder = ReminderMother.pendingForCrop({
      plantInstanceIds: [plantInstanceId]
    });
    const primitives = reminder.toPrimitives();

    const document = reminderPersistenceMapper.toMongoDocument(reminder);

    expect(document._id).toStrictEqual(toMongoId(primitives.id));
    expect(document.userId).toStrictEqual(toMongoId(primitives.userId));
    expect(document.bedId).toStrictEqual(toMongoId(primitives.bedId));
    expect(document.plantInstanceIds?.[0]).toStrictEqual(
      toMongoId(plantInstanceId)
    );
  });

  it('should store the crop set as UUID binaries in its order and read it back', () => {
    const ids = [randomPlantInstanceId(), randomPlantInstanceId()];
    const reminder = ReminderMother.pendingForCrop({ plantInstanceIds: ids });

    const document = reminderPersistenceMapper.toMongoDocument(reminder);

    expect(document.plantInstanceIds).toEqual(ids.map((id) => toMongoId(id)));
    expect(
      reminderPersistenceMapper.fromMongoDocument(document).target
        .plantInstanceIds
    ).toEqual(ids);
  });

  it('should store the entries of its work as UUID binaries and read them back', () => {
    const recordedEntryIds = [
      randomCultivationLogEntryId(),
      randomCultivationLogEntryId()
    ];
    const reminder = ReminderMother.completed({ recordedEntryIds });

    const document = reminderPersistenceMapper.toMongoDocument(reminder);

    expect(document.recordedEntryIds).toEqual(
      recordedEntryIds.map((id) => toMongoId(id))
    );
    expect(
      reminderPersistenceMapper.fromMongoDocument(document).toPrimitives()
    ).toEqual(reminder.toPrimitives());
  });

  it('should store that a person changed a plan of the system and read it back', () => {
    const reminder = ReminderMother.systemFollowUp(randomReminderId());
    reminder.dismiss(undefined, ReminderMother.ACTOR, ReminderMother.SYSTEM_AT);

    const document = reminderPersistenceMapper.toMongoDocument(reminder);

    expect(document.changedByPerson).toBe(true);
    expect(
      reminderPersistenceMapper.fromMongoDocument(document).toPrimitives()
    ).toEqual(reminder.toPrimitives());
  });

  it('should store the entry that closed it with its id as a UUID binary and read it back', () => {
    const entry = {
      id: randomCultivationLogEntryId(),
      recordedAt: new Date('2026-12-06T04:59:58.000Z')
    };
    const reminder = ReminderMother.pendingForBed();
    reminder.completeBySystem(ReminderMother.SYSTEM_AT, entry);

    const document = reminderPersistenceMapper.toMongoDocument(reminder);

    expect(document.resolvedByEntry).toEqual({
      id: toMongoId(entry.id),
      recordedAt: entry.recordedAt
    });
    expect(
      reminderPersistenceMapper.fromMongoDocument(document).toPrimitives()
    ).toEqual(reminder.toPrimitives());
  });

  it('should leave absent optional fields out of a bed reminder document', () => {
    const document = reminderPersistenceMapper.toMongoDocument(
      ReminderMother.pendingForBed()
    );

    expect(document).not.toHaveProperty('plantInstanceIds');
    expect(document).not.toHaveProperty('plantInstanceId');
    expect(document).not.toHaveProperty('resolvedAt');
    expect(document).not.toHaveProperty('dismissedReason');
    expect(document).not.toHaveProperty('notes');
    expect(document).not.toHaveProperty('notesByOther');
    expect(document).not.toHaveProperty('anomalySlug');
    expect(document).not.toHaveProperty('cause');
    expect(document).not.toHaveProperty('deferral');
    expect(document).not.toHaveProperty('resolutionCode');
    expect(document).not.toHaveProperty('recordedEntryIds');
    expect(document).not.toHaveProperty('changedByPerson');
    expect(document).not.toHaveProperty('resolvedByEntry');
  });

  it('should store who made the reminder', () => {
    const document = reminderPersistenceMapper.toMongoDocument(
      ReminderMother.pendingForBed()
    );

    expect(document.origin).toBe('user');
  });

  it('should store the previous reminder of a follow-up as a UUID binary', () => {
    const previousReminderId = randomReminderId();

    const document = reminderPersistenceMapper.toMongoDocument(
      ReminderMother.systemFollowUp(previousReminderId)
    );

    expect(document.origin).toBe('system');
    expect(document.cause).toEqual({
      kind: 'followUp',
      previousReminderId: toMongoId(previousReminderId)
    });
  });

  it('should copy an anomaly risk, its slug, a deferral and a resolution code as they are', () => {
    const risk = reminderPersistenceMapper.toMongoDocument(
      ReminderMother.systemAnomalyRisk('emergenceWindow', 'aphid')
    );
    const deferred = reminderPersistenceMapper.toMongoDocument(
      ReminderMother.deferred(['2026-12-08'], { scheduledDate: '2026-12-06' })
    );
    const closed = reminderPersistenceMapper.toMongoDocument(
      ReminderMother.dismissedBySystem('bedRemoved')
    );

    expect(risk.cause).toEqual({
      kind: 'anomalyRisk',
      outlookEntry: 'emergenceWindow'
    });
    expect(risk.anomalySlug).toBe('aphid');
    expect(deferred.deferral).toEqual({
      originalDate: '2026-12-06',
      reason: 'rain'
    });
    expect(closed.resolutionCode).toBe('bedRemoved');
  });

  it('should keep the due day as a calendar-day string and the resolution as a date', () => {
    const document = reminderPersistenceMapper.toMongoDocument(
      ReminderMother.completed()
    );

    expect(document.scheduledDate).toBe(ReminderMother.DEFAULT_DAY);
    expect(document.resolvedAt).toEqual(ReminderMother.RESOLVED_AT);
  });

  it.each([
    ['a bed reminder', () => ReminderMother.pendingForBed()],
    ['a crop reminder', () => ReminderMother.pendingForCrop()],
    ['a completed reminder', () => ReminderMother.completed()],
    [
      'a reminder whose notes someone else wrote',
      () => ReminderMother.withNotes('kept', { notesByOther: true })
    ],
    [
      'a dismissed reminder with a reason',
      () => ReminderMother.dismissedWithReason('rain', { notes: 'kept' })
    ],
    [
      'a system follow-up',
      () => ReminderMother.systemFollowUp(randomReminderId())
    ],
    [
      'a system treatment for an anomaly risk',
      () => ReminderMother.systemAnomalyRisk('weatherRisk', 'aphid')
    ],
    [
      'a deferred reminder',
      () => ReminderMother.deferred(['2026-12-08', '2026-12-09'])
    ],
    [
      'a reminder completed by the system',
      () => ReminderMother.completedBySystem()
    ]
  ])('should round-trip %s', (_label, build) => {
    const reminder = build();

    const roundTripped = reminderPersistenceMapper.fromMongoDocument(
      reminderPersistenceMapper.toMongoDocument(reminder)
    );

    expect(roundTripped.toPrimitives()).toEqual(reminder.toPrimitives());
  });

  it.each([
    'watering',
    'fertilization',
    'pruning',
    'treatment',
    'rotation',
    'harvest',
    'transplant'
  ] as const)(
    'reads an earlier stored %s reminder with the same content and writing nothing',
    (type) => {
      const reminder = ReminderMother.pendingForBed({ type });
      const document = reminderPersistenceMapper.toMongoDocument(reminder);

      const restored = reminderPersistenceMapper.fromMongoDocument(document);

      expect(restored.toPrimitives()).toStrictEqual(reminder.toPrimitives());
      expect(reminderPersistenceMapper.toMongoDocument(restored)).toStrictEqual(
        document
      );
    }
  );
});
