import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { AccountSessions } from '../__fixtures__/accountSessions.js';

describe('a deletion request that coincides with another change', () => {
  let context: DbTestContext;
  let accounts: AccountSessions;

  beforeAll(async () => {
    context = await createDbTestContext();
  });

  beforeEach(async () => {
    await context.reset();
    accounts = new AccountSessions(context.db);
  });

  afterAll(async () => {
    await context.close();
  });

  it('should be stored when the password changes at the same moment', async () => {
    const current = await accounts.signIn(await accounts.storeAccount());
    accounts.beforeNextWrite(() => accounts.changePassword(current));

    await accounts.requestDeletion(current.userId);

    const stored = await accounts.authRepository.searchById(current.userId);
    expect(stored?.isPendingDeletion()).toBe(true);
    await expect(accounts.isServed(current)).resolves.toBe(false);
  });

  it('should not leave open a sign-in that read the account before it', async () => {
    const readBefore = await accounts.storeAccount();

    await accounts.requestDeletion(readBefore.id);
    const late = await accounts.signIn(readBefore);

    await expect(accounts.isServed(late)).resolves.toBe(false);
  });
});
