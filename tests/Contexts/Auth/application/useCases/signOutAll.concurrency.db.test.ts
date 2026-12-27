import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { AccountSessions } from '../__fixtures__/accountSessions.js';

describe('a sign-out of all devices that coincides with another change', () => {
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

  it('should let a password reset with a valid link go on', async () => {
    const { user, token } = await accounts.storeAccountWithResetToken();
    const open = await accounts.signIn(user);
    accounts.beforeNextWrite(() => accounts.signOutAll(user.id));

    await expect(accounts.resetPassword(token)).resolves.toBeUndefined();

    const stored = await accounts.authRepository.searchById(user.id);
    expect(stored?.sessionGeneration.number).toBe(2);
    await expect(accounts.isServed(open)).resolves.toBe(false);
  });

  it('should win over a password change that is written later', async () => {
    const current = await accounts.signIn(await accounts.storeAccount());
    accounts.beforeNextWrite(() => accounts.signOutAll(current.userId));

    await expect(accounts.changePassword(current)).rejects.toThrow(
      DomainConflictException
    );

    await expect(accounts.isServed(current)).resolves.toBe(false);
  });

  it('should close the session kept by a password change that is written first', async () => {
    const current = await accounts.signIn(await accounts.storeAccount());
    accounts.beforeNextWrite(() => accounts.changePassword(current));

    await accounts.signOutAll(current.userId);

    await expect(accounts.isServed(current)).resolves.toBe(false);
  });
});
