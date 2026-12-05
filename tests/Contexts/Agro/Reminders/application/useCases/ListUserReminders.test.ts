import { ListUserReminders } from '../../../../../../src/Contexts/Agro/Reminders/application/useCases/ListUserReminders.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { ReminderRepositoryMock } from '../../__mocks__/ReminderRepositoryMock.js';

describe('ListUserReminders', () => {
  let reminders: ReminderRepositoryMock;
  let useCase: ListUserReminders;
  const userId = randomUserId();

  beforeEach(() => {
    reminders = new ReminderRepositoryMock();
    useCase = new ListUserReminders({ reminderRepository: reminders });
  });

  it('should pass the filter, sort and pagination through, scoped to the caller', async () => {
    await useCase.execute(userId, {
      filter: {
        status: { eq: 'pending' },
        scheduledDate: { gte: '2026-12-01', lte: '2026-12-07' }
      },
      sort: { scheduledDate: 'desc' },
      pagination: { page: 2, limit: 10 }
    });

    reminders.assertListOwnedHasBeenCalledWith({
      filter: {
        status: { eq: 'pending' },
        scheduledDate: { gte: '2026-12-01', lte: '2026-12-07' },
        userId: { eq: userId }
      },
      sort: { scheduledDate: 'desc' },
      pagination: { page: 2, limit: 10 }
    });
  });

  it('should scope to the caller even when the filter names another user', async () => {
    await useCase.execute(userId, {
      filter: { userId: { eq: randomUserId() } }
    });

    reminders.assertListOwnedHasBeenCalledWith(
      expect.objectContaining({ filter: { userId: { eq: userId } } })
    );
  });

  it('should sort by due day ascending when no sort is given', async () => {
    await useCase.execute(userId);

    reminders.assertListOwnedHasBeenCalledWith(
      expect.objectContaining({ sort: { scheduledDate: 'asc' } })
    );
  });

  it.each([
    ['one anomaly', { eq: 'aphid' }],
    ['several anomalies', { in: ['aphid', 'powdery-mildew'] }]
  ])(
    'should pass the filter by %s through, scoped to the caller',
    async (_case, anomaly) => {
      await useCase.execute(userId, {
        filter: {
          anomaly,
          status: { eq: 'pending' },
          userId: { eq: randomUserId() }
        }
      });

      reminders.assertListOwnedHasBeenCalledWith(
        expect.objectContaining({
          filter: {
            anomaly,
            status: { eq: 'pending' },
            userId: { eq: userId }
          }
        })
      );
    }
  );
});
