import { GetReminderById } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/GetReminderById.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

describe('GetReminderById', () => {
  let reminders: ReminderRepositoryMock;
  let garden: SharedGarden;
  let useCase: GetReminderById;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    useCase = new GetReminderById({
      reminderRepository: reminders,
      gardenAccess: garden.gardenAccess
    });
  });

  it("should return the owner's reminder", async () => {
    const reminder = ReminderMother.pendingForCrop();
    reminders.addToStorage(reminder);

    const found = await useCase.execute(reminder.id, reminder.userId);

    expect(found.toPrimitives()).toEqual(reminder.toPrimitives());
  });

  it('should return the reminder of a shared bed to its editor', async () => {
    const reminder = ReminderMother.pendingForBed({
      userId: garden.owner.id,
      bedId: garden.addBed(garden.shared).id
    });
    reminders.addToStorage(reminder);

    const found = await useCase.execute(reminder.id, garden.editor.id);

    expect(found.toPrimitives()).toEqual(reminder.toPrimitives());
  });

  it("should answer not found for another user's reminder", async () => {
    const reminder = ReminderMother.pendingForBed();
    reminders.addToStorage(reminder);

    const read = useCase.execute(reminder.id, randomUserId());

    await expect(read).rejects.toBeInstanceOf(DomainNotFoundException);
  });

  it('should answer not found for an unknown reminder', async () => {
    const read = useCase.execute(
      ReminderMother.pendingForBed().id,
      randomUserId()
    );

    await expect(read).rejects.toBeInstanceOf(DomainNotFoundException);
  });
});
