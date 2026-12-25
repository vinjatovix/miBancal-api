import { InvalidSessionException } from '../../../../../src/Contexts/Auth/domain/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { AccountSessions } from '../__fixtures__/accountSessions.js';

describe('a renewal that coincides with a sign-out', () => {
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

  it('should give no token when the sign-out is stored during the renewal', async () => {
    const current = await accounts.signIn(await accounts.storeAccount());
    accounts.beforeNextExtension(() => accounts.signOut(current));

    await expect(accounts.renew(current)).rejects.toThrow(
      InvalidSessionException
    );

    await expect(accounts.isServed(current)).resolves.toBe(false);
  });

  it('should refuse the renewed token when the sign-out is stored after it', async () => {
    const current = await accounts.signIn(await accounts.storeAccount());

    const token = await accounts.renew(current);
    await accounts.signOut(current);

    await expect(accounts.isServed({ token })).resolves.toBe(false);
  });

  it('should refuse the renewed token when every session closes during the renewal', async () => {
    const current = await accounts.signIn(await accounts.storeAccount());
    accounts.beforeNextExtension(() => accounts.signOutAll(current.userId));

    const token = await accounts.renew(current);

    await expect(accounts.isServed({ token })).resolves.toBe(false);
  });
});
