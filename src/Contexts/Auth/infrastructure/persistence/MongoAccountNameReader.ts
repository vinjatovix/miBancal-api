import type { Db } from 'mongodb';

import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoRepository } from '../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import type { AccountNameReader } from '../../application/queries/AccountNameReader.js';

type NameField = 'username' | 'email';

export class MongoAccountNameReader
  extends MongoRepository
  implements AccountNameReader
{
  constructor({ db }: { db: Db }) {
    super(db);
  }

  protected entityName(): string {
    return 'User';
  }

  protected collectionName(): string {
    return 'users';
  }

  async usernamesOf(
    accountIds: readonly string[]
  ): Promise<ReadonlyMap<string, string>> {
    return this.namesOf(accountIds, 'username');
  }

  async emailsOf(
    accountIds: readonly string[]
  ): Promise<ReadonlyMap<string, string>> {
    return this.namesOf(accountIds, 'email');
  }

  private async namesOf(
    accountIds: readonly string[],
    field: NameField
  ): Promise<ReadonlyMap<string, string>> {
    if (accountIds.length === 0) return new Map();

    const accounts = await this.collection()
      .find<{ _id: unknown } & Record<NameField, string>>(
        { _id: { $in: [...new Set(accountIds)].map((id) => toMongoId(id)) } },
        { projection: { [field]: 1 }, ...this.sessionOptions() }
      )
      .toArray();

    return new Map(
      accounts.map((account) => [fromMongoId(account._id), account[field]])
    );
  }
}
