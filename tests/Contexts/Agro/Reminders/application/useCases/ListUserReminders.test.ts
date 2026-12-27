import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { ListUserReminders } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/ListUserReminders.js';
import type { ReminderListOptions } from '../../../../../../src/Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';
import { ReminderMother } from '../../domain/mothers/ReminderMother.js';

describe('ListUserReminders', () => {
  let garden: SharedGarden;
  let reminders: ReminderRepositoryMock;
  let useCase: ListUserReminders;

  beforeEach(() => {
    garden = new SharedGarden();
    reminders = new ReminderRepositoryMock();
    useCase = new ListUserReminders({
      reminderRepository: reminders,
      gardenAccess: garden.gardenAccess
    });
  });

  it('should pass the filter, sort and pagination through, scoped to the caller', async () => {
    const options: ReminderListOptions = {
      filter: {
        status: { eq: 'pending' },
        scheduledDate: { gte: '2026-12-01', lte: '2026-12-07' },
        anomaly: { in: ['aphid', 'powdery-mildew'] }
      },
      sort: { scheduledDate: 'desc' },
      pagination: { page: 2, limit: 10 }
    };

    await useCase.execute(garden.owner.id, options);

    reminders.assertListWithinHasBeenCalledWith(
      { ownerId: garden.owner.id, sharedBeds: [] },
      options
    );
  });

  it('should sort by due day ascending when no sort is given', async () => {
    await useCase.execute(garden.owner.id);

    reminders.assertListWithinHasBeenCalledWith(expect.anything(), {
      sort: { scheduledDate: 'asc' }
    });
  });

  it('should reach the active beds of the shared location, whatever bed the filter names', async () => {
    const shared = garden.addBed(garden.shared);
    garden.addDeletedBed(garden.shared);
    garden.addBed(garden.unshared);
    const filter = { bedId: { eq: randomBedId() } };

    await useCase.execute(garden.editor.id, { filter });

    reminders.assertListWithinHasBeenCalledWith(
      {
        ownerId: garden.editor.id,
        sharedBeds: [{ ownerId: garden.owner.id, bedIds: [shared.id] }]
      },
      { filter, sort: { scheduledDate: 'asc' } }
    );
  });
  describe('marks of each reminder', () => {
    const storedOn = (bed: Bed): string => {
      const reminder = ReminderMother.forBed(bed.id, { userId: bed.userId });
      reminders.addToStorage(reminder);

      return reminder.id;
    };

    it('should tell own from shared, and where the bed is now', async () => {
      const own = storedOn(garden.addBed(garden.editorsOwn));
      const shared = storedOn(garden.addBed(garden.shared));

      const { data } = await useCase.execute(garden.editor.id);

      expect(
        data.map(({ reminder, ...marks }) => ({ id: reminder.id, ...marks }))
      ).toEqual([
        { id: own, permission: 'owner', locationId: garden.editorsOwn.id },
        { id: shared, permission: 'editor', locationId: garden.shared.id }
      ]);
    });

    it('should leave the location out when the bed has none', async () => {
      storedOn(garden.addBed(garden.editorsOwn, { locationId: null }));

      const { data } = await useCase.execute(garden.editor.id);

      expect(data).toHaveLength(1);
      expect(data[0]).not.toHaveProperty('locationId');
    });

    it('should give the owner the last location of a deleted bed', async () => {
      storedOn(garden.addDeletedBed(garden.shared));

      const { data } = await useCase.execute(garden.owner.id);

      expect(data).toEqual([
        expect.objectContaining({ locationId: garden.shared.id })
      ]);
    });

    it('should read the beds of a page once, and none for an empty page', async () => {
      const readBeds = jest.spyOn(garden.bedRepository, 'findOfAnyOwnerByIds');
      await useCase.execute(garden.owner.id);
      expect(readBeds).not.toHaveBeenCalled();

      const bed = garden.addBed(garden.shared);
      storedOn(bed);
      storedOn(bed);
      await useCase.execute(garden.owner.id);

      expect(readBeds.mock.calls).toEqual([[[bed.id]]]);
    });
  });

  it('should reach only own or only shared beds when asked, without telling the repository why', async () => {
    const shared = garden.addBed(garden.shared);

    await useCase.execute(garden.editor.id, { permissions: ['editor'] });

    reminders.assertListWithinHasBeenCalledWith(
      { sharedBeds: [{ ownerId: garden.owner.id, bedIds: [shared.id] }] },
      { sort: { scheduledDate: 'asc' } }
    );
  });

  it('should reach only the own reminders when asked', async () => {
    garden.addBed(garden.shared);

    await useCase.execute(garden.editor.id, { permissions: ['owner'] });

    reminders.assertListWithinHasBeenCalledWith(
      { ownerId: garden.editor.id, sharedBeds: [] },
      { sort: { scheduledDate: 'asc' } }
    );
  });
});
