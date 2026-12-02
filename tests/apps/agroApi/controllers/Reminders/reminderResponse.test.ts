import { toReminderResponse } from '../../../../../src/apps/agroApi/controllers/Reminders/reminderResponse.js';
import { reminderResponseSchema } from '../../../../../src/apps/agroApi/controllers/Reminders/responseSchemas.js';
import type { Reminder } from '../../../../../src/Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { ReminderMother } from '../../../../Contexts/Agro/Reminders/domain/mothers/ReminderMother.js';

const asJson = (reminder: Reminder): Record<string, unknown> =>
  JSON.parse(JSON.stringify(toReminderResponse(reminder))) as Record<
    string,
    unknown
  >;

const holdsNull = (value: unknown): boolean => {
  if (value === null) return true;
  if (typeof value !== 'object') return false;

  return Object.values(value).some(holdsNull);
};

describe('toReminderResponse', () => {
  it('answers a bed reminder without a crop', () => {
    const body = asJson(ReminderMother.pendingForBed());

    expect(body).toMatchObject({ scope: 'bed' });
    expect(body).not.toHaveProperty('plantInstanceId');
  });

  it('answers a crop reminder with its crop', () => {
    const reminder = ReminderMother.pendingForCrop();

    expect(asJson(reminder)).toMatchObject({
      scope: 'instance',
      plantInstanceId: reminder.toPrimitives().plantInstanceId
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
    ['a dismissed reminder', ReminderMother.dismissedWithReason('Too cold')]
  ])('answers %s that matches the published schema', (_label, reminder) => {
    const body = asJson(reminder);

    expect(holdsNull(body)).toBe(false);
    expect(reminderResponseSchema.safeParse(body).success).toBe(true);
  });

  it('rejects a response carrying an undeclared field', () => {
    const body = { ...asJson(ReminderMother.pendingForBed()), deletedAt: 'x' };

    expect(reminderResponseSchema.safeParse(body).success).toBe(false);
  });
});
