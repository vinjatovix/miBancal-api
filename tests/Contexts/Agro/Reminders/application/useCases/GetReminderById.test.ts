import { GetReminderById } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/GetReminderById.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

describe('GetReminderById', () => {
  let reminders: ReminderRepositoryMock;
  let useCase: GetReminderById;

  beforeEach(() => {
    reminders = new ReminderRepositoryMock();
    useCase = new GetReminderById({ reminderRepository: reminders });
  });

  it("should return the owner's reminder", async () => {
    const reminder = ReminderMother.pendingForCrop();
    reminders.addToStorage(reminder);

    const found = await useCase.execute(reminder.id, reminder.userId);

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
