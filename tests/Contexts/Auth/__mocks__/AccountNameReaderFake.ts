import type { AccountNameReader } from '../../../../src/Contexts/Auth/application/queries/AccountNameReader.js';

type KnownAccount = { id: string; username: string; email: string };

export class AccountNameReaderFake implements AccountNameReader {
  private readonly accounts: KnownAccount[] = [];
  /** Names of the operations, in the order they ran. */
  readonly calls: string[] = [];

  know(account: KnownAccount): this {
    this.accounts.push(account);
    return this;
  }

  usernamesOf(ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
    this.calls.push('usernamesOf');
    return Promise.resolve(
      new Map(this.among(ids).map(({ id, username }) => [id, username]))
    );
  }

  emailsOf(ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
    this.calls.push('emailsOf');
    return Promise.resolve(
      new Map(this.among(ids).map(({ id, email }) => [id, email]))
    );
  }

  private among(ids: readonly string[]): KnownAccount[] {
    return this.accounts.filter(({ id }) => ids.includes(id));
  }
}
