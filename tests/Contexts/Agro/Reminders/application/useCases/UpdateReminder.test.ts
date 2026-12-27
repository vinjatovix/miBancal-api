import { UpdateReminder } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/UpdateReminder.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

const ACTOR = 'gardener';
const NOW = new Date('2026-12-06T09:30:00.000Z');

describe('UpdateReminder', () => {
  let reminders: ReminderRepositoryMock;
  let garden: SharedGarden;
  let useCase: UpdateReminder;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    useCase = new UpdateReminder({
      reminderRepository: reminders,
      gardenAccess: garden.gardenAccess,
      clock: () => NOW
    });
  });

  it("should answer not found for another user's reminder", async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);

    const update = useCase.execute(
      { id: reminder.id, userId: randomUserId(), status: 'completed' },
      ACTOR,
      [0]
    );

    await expect(update).rejects.toBeInstanceOf(DomainNotFoundException);
    reminders.assertUpdateNotCalled();
  });

  it('should let an editor change the reminder of a shared bed and sign as them', async () => {
    const reminder = ReminderMother.withNotes('of the owner', {
      userId: garden.owner.id,
      bedId: garden.addBed(garden.shared).id
    });
    reminders.addToStorage(reminder);

    await useCase.execute(
      { id: reminder.id, userId: garden.editor.id, notes: 'of the editor' },
      garden.editor.username,
      [0]
    );

    expect(reminders.getLastUpdateArgs()[1]).toMatchObject({
      userId: garden.owner.id,
      notes: 'of the editor',
      notesByOther: true,
      metadata: {
        createdBy: ReminderMother.ACTOR,
        updatedBy: garden.editor.username
      }
    });
  });

  it('should reject a stale version without writing', async () => {
    const reminder = ReminderMother.pendingForBed({ version: 2 });
    reminders.addToStorage(reminder);

    const update = useCase.execute(
      { id: reminder.id, userId: reminder.userId, status: 'completed' },
      ACTOR,
      [1]
    );

    await expect(update).rejects.toBeInstanceOf(DomainStaleVersionException);
    reminders.assertUpdateNotCalled();
  });

  it('should complete with the clock instant and advance the version', async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      { id: reminder.id, userId: reminder.userId, status: 'completed' },
      ACTOR,
      [0]
    );

    const [current, next] = reminders.getLastUpdateArgs();
    expect(current.status).toBe('pending');
    expect(next).toMatchObject({ status: 'completed', resolvedAt: NOW });
    expect(updated.version).toBe(1);
  });

  it('should keep the version when nothing changes', async () => {
    const reminder = ReminderMother.completed();
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      { id: reminder.id, userId: reminder.userId, status: 'completed' },
      ACTOR,
      [0]
    );

    expect(updated.version).toBe(0);
    expect(updated.resolvedAt).toEqual(ReminderMother.RESOLVED_AT);
  });

  it('should dismiss with the trimmed reason', async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      {
        id: reminder.id,
        userId: reminder.userId,
        status: 'dismissed',
        dismissedReason: ' rain '
      },
      ACTOR,
      [0]
    );

    expect(updated.dismissedReason).toBe('rain');
  });

  it('should leave omitted details unchanged', async () => {
    const reminder = ReminderMother.withNotes('kept', { type: 'pruning' });
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      { id: reminder.id, userId: reminder.userId, scheduledDate: '2026-12-24' },
      ACTOR,
      [0]
    );

    expect(updated.scheduledDate.toString()).toBe('2026-12-24');
    expect(updated.notes).toBe('kept');
    expect(updated.type).toBe('pruning');
  });

  it('should remove the notes on null', async () => {
    const reminder = ReminderMother.withNotes('old');
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      { id: reminder.id, userId: reminder.userId, notes: null },
      ACTOR,
      [0]
    );

    expect(updated.notes).toBeUndefined();
    expect(reminders.getLastUpdateArgs()[1]).not.toHaveProperty('notes');
  });

  it('should reject details on a resolved reminder without writing', async () => {
    const reminder = ReminderMother.completed();
    reminders.addToStorage(reminder);

    const update = useCase.execute(
      { id: reminder.id, userId: reminder.userId, type: 'harvest' },
      ACTOR,
      [0]
    );

    await expect(update).rejects.toBeInstanceOf(DomainConflictException);
    reminders.assertUpdateNotCalled();
  });

  it('should reject a change of type on a system reminder without writing', async () => {
    const reminder = ReminderMother.systemAnomalyRisk(
      'emergenceWindow',
      'aphid'
    );
    reminders.addToStorage(reminder);

    const update = useCase.execute(
      { id: reminder.id, userId: reminder.userId, type: 'watering' },
      ACTOR,
      [0]
    );

    await expect(update).rejects.toBeInstanceOf(DomainConflictException);
    reminders.assertUpdateNotCalled();
  });

  it('should save a rescheduled deferred reminder without its deferral', async () => {
    const reminder = ReminderMother.deferred(['2026-12-08']);
    reminders.addToStorage(reminder);

    const updated = await useCase.execute(
      { id: reminder.id, userId: reminder.userId, scheduledDate: '2026-12-15' },
      ACTOR,
      [reminder.version]
    );

    expect(updated.deferral).toBeUndefined();
    expect(reminders.getLastUpdateArgs()[1]).not.toHaveProperty('deferral');
  });
});
