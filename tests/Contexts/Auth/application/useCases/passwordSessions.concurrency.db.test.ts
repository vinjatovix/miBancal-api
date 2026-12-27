import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { AccountSessions } from '../__fixtures__/accountSessions.js';

describe('sessions during a change of the password', () => {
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

  it('should not leave open a sign-in that read the old password before a change', async () => {
    const readBefore = await accounts.storeAccount();
    const current = await accounts.signIn(readBefore);

    await accounts.changePassword(current);
    const late = await accounts.signIn(readBefore);

    await expect(accounts.isServed(late)).resolves.toBe(false);
    await expect(accounts.isServed(current)).resolves.toBe(true);
  });

  it('should not leave open a sign-in that read the old password before a reset', async () => {
    const { user: readBefore, token } =
      await accounts.storeAccountWithResetToken();

    await accounts.resetPassword(token);
    const late = await accounts.signIn(readBefore);

    await expect(accounts.isServed(late)).resolves.toBe(false);
  });

  it('should not open again a session that signed out during its password change', async () => {
    const current = await accounts.signIn(await accounts.storeAccount());
    accounts.beforeNextWrite(() => accounts.signOut(current));

    await accounts.changePassword(current);

    await expect(accounts.isServed(current)).resolves.toBe(false);
  });
});
