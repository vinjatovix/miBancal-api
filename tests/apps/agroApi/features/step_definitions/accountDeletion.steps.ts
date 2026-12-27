import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import { getEnvs } from '../../../../../src/apps/agroApi/config/plugins/envs.plugin.js';
import { MongoPlantLikesCounterRepository } from '../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantLikesCounterRepository.js';
import { MongoAuthRepository } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import { EraseDueAccounts } from '../../../../../src/Contexts/PersonalData/application/index.js';
import {
  AUDITED_RECORD_KINDS,
  type AuditedRecordKind,
  ERASABLE_RECORD_KINDS,
  type ErasableRecordKind,
  ERASED_AUTHOR_MARK,
  USER_OWNED_RECORD_KINDS
} from '../../../../../src/Contexts/PersonalData/domain/index.js';
import {
  MongoAuthorEraser,
  MongoOwnedRecordsEraser,
  PERSONAL_DATA_INVENTORY
} from '../../../../../src/Contexts/PersonalData/infrastructure/index.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoUnitOfWork } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoUnitOfWork.js';
import { buildLogger } from '../../../../../src/Contexts/shared/plugins/index.js';
import { rawCollection, suite, type AgroWorld } from './utils/index.js';

type StoredIndex = {
  name?: string;
  key: unknown;
  expireAfterSeconds?: number;
};

const OTHER_GARDENER_ACCOUNT = 'other account';
const MINUTE_MS = 60 * 1000;
const NINETY_DAYS_IN_SECONDS = 90 * 24 * 60 * 60;

const readIndexes = new WeakMap<AgroWorld, StoredIndex[]>();
const listedCollections = new WeakMap<AgroWorld, string[]>();

const sessionLifetimeMs = (): number => getEnvs().SESSION_LIFETIME_MS;

const longerAgoThanOneSessionLifetime = (): Date =>
  new Date(Date.now() - sessionLifetimeMs() - 2 * MINUTE_MS);

const withinTheLastSessionLifetime = (): Date =>
  new Date(Date.now() - sessionLifetimeMs() / 2);

const storedAccount = async (
  email: string
): Promise<Record<string, unknown>> => {
  const account = await rawCollection('users').findOne({ email });
  assert.exists(account, `No account stored with email ${email}`);

  return account;
};

const markAsked = async (email: string, at: Date): Promise<void> => {
  const result = await rawCollection('users').updateOne(
    { email },
    { $set: { deletionRequestedAt: at } }
  );

  assert.strictEqual(result.matchedCount, 1, `No account with email ${email}`);
};

const signedInEmail = (world: AgroWorld): string => {
  assert.exists(world.loggedInEmail, 'No account is signed in');

  return world.loggedInEmail;
};

const signedInAccount = (
  world: AgroWorld
): { id: string; username: string } => {
  const seeded = world.seededUsers.get(signedInEmail(world));
  assert.exists(seeded, 'The signed-in account was not seeded');

  return seeded;
};

const signedInId = (world: AgroWorld): string => signedInAccount(world).id;

const storedPlantMetadata = async (
  world: AgroWorld
): Promise<Record<string, unknown>> => {
  assert.exists(world.plantId, 'No plant was seeded in this scenario');
  const plant = await rawCollection('plants').findOne({
    _id: toMongoId(world.plantId)
  });
  assert.exists(plant, 'The plant is no longer stored');
  assert.isObject(plant.metadata, 'The plant holds no metadata');

  return plant.metadata as Record<string, unknown>;
};

const otherGardenerId = (world: AgroWorld): string => {
  const id = world.namedIds.get(OTHER_GARDENER_ACCOUNT);
  assert.exists(id, 'No other gardener was seeded');

  return id;
};

const recordsOf = (
  kind: ErasableRecordKind,
  userId: string
): Promise<number> => {
  const { collection, holderField } = PERSONAL_DATA_INVENTORY[kind];

  return rawCollection(collection).countDocuments({
    [holderField]: toMongoId(userId)
  });
};

const recordsPerKind = async (
  userId: string
): Promise<Record<string, number>> =>
  Object.fromEntries(
    await Promise.all(
      ERASABLE_RECORD_KINDS.map(
        async (kind) => [kind, await recordsOf(kind, userId)] as const
      )
    )
  );

const isRecordKind = (kind: string): kind is ErasableRecordKind =>
  (ERASABLE_RECORD_KINDS as readonly string[]).includes(kind);

const runAccountErasure = async (): Promise<void> => {
  const db = suite().client.db();
  const logger = buildLogger('cucumberAccountErasure');

  await new EraseDueAccounts({
    authRepository: new MongoAuthRepository({ db }),
    ownedRecordsEraser: new MongoOwnedRecordsEraser({ db }),
    authorEraser: new MongoAuthorEraser({ db }),
    plantLikesCounterRepository: new MongoPlantLikesCounterRepository({ db }),
    unitOfWork: new MongoUnitOfWork({ DBClient: suite().client, logger }),
    clock: () => new Date(),
    logger,
    sessionLifetimeMs: sessionLifetimeMs()
  }).execute();
};

Given(
  'the account {string} asked to be deleted at {string}',
  async function (this: AgroWorld, email: string, at: string) {
    await markAsked(email, new Date(at));
  }
);

Given(
  'the signed-in account asked to be deleted at {string}',
  async function (this: AgroWorld, at: string) {
    await markAsked(signedInEmail(this), new Date(at));
  }
);

Given(
  'the signed-in account asked to be deleted longer ago than one session lifetime',
  async function (this: AgroWorld) {
    await markAsked(signedInEmail(this), longerAgoThanOneSessionLifetime());
  }
);

Given(
  'the signed-in account asked to be deleted within the last session lifetime',
  async function (this: AgroWorld) {
    await markAsked(signedInEmail(this), withinTheLastSessionLifetime());
  }
);

Given(
  'an active account with email {string} and username {string} asked to be deleted longer ago than one session lifetime',
  async function (this: AgroWorld, email: string, username: string) {
    await suite().seeders.user.create({ email, username });
    await markAsked(email, longerAgoThanOneSessionLifetime());
  }
);

Given(
  'the beds of the signed-in gardener were already erased',
  async function (this: AgroWorld) {
    await rawCollection(PERSONAL_DATA_INVENTORY.beds.collection).deleteMany({
      userId: toMongoId(signedInId(this))
    });
  }
);

Given(
  'the plant was created and last edited by the signed-in gardener',
  async function (this: AgroWorld) {
    assert.exists(this.plantId, 'No plant was seeded in this scenario');
    const { username } = signedInAccount(this);

    await rawCollection('plants').updateOne(
      { _id: toMongoId(this.plantId) },
      {
        $set: { 'metadata.createdBy': username, 'metadata.updatedBy': username }
      }
    );
  }
);

const seededAccount = (
  world: AgroWorld,
  name: string
): { id: string; username: string } => {
  const seeded = [...world.seededUsers.values()].find(
    ({ username }) => username === name
  );
  assert.exists(seeded, `No gardener ${name} was seeded`);

  return seeded;
};

const authorFieldsOf = (kind: AuditedRecordKind): readonly string[] =>
  kind === 'cultivationLogEntries'
    ? ['recordedBy']
    : ['metadata.createdBy', 'metadata.updatedBy'];

const recordsNaming = async (username: string): Promise<number> => {
  const counts = await Promise.all(
    AUDITED_RECORD_KINDS.map((kind) =>
      rawCollection(PERSONAL_DATA_INVENTORY[kind].collection).countDocuments({
        $or: authorFieldsOf(kind).map((field) => ({ [field]: username }))
      })
    )
  );

  return counts.reduce((total, count) => total + count, 0);
};

Given(
  'the gardener {string} created and last changed everything in the gardens of {string}',
  async function (this: AgroWorld, author: string, owner: string) {
    const { username } = seededAccount(this, author);
    const { id } = seededAccount(this, owner);

    for (const kind of AUDITED_RECORD_KINDS) {
      const { collection } = PERSONAL_DATA_INVENTORY[kind];
      const { matchedCount } = await rawCollection(collection).updateMany(
        { userId: toMongoId(id) },
        {
          $set: Object.fromEntries(
            authorFieldsOf(kind).map((field) => [field, username])
          )
        }
      );
      assert.isAbove(matchedCount, 0, `${owner} has no ${kind}`);
    }
  }
);

Given(
  'the bed {string} was deleted',
  async function (this: AgroWorld, name: string) {
    const id = this.namedIds.get(name);
    assert.exists(id, `No bed ${name} was seeded`);
    await rawCollection('beds').updateOne(
      { _id: toMongoId(id) },
      { $set: { deletedAt: new Date() } }
    );
  }
);

Then(
  'no stored garden record should name {string}',
  async function (this: AgroWorld, username: string) {
    assert.strictEqual(await recordsNaming(username), 0);
  }
);

Then(
  '{int} stored garden records should name the mark of a deleted account',
  async function (this: AgroWorld, count: number) {
    assert.strictEqual(await recordsNaming(ERASED_AUTHOR_MARK), count);
  }
);

Then(
  'the gardener {string} should still hold {int} record(s) in {string}',
  async function (this: AgroWorld, name: string, count: number, kind: string) {
    if (!isRecordKind(kind)) assert.fail(`Unknown record kind ${kind}`);

    assert.strictEqual(
      await recordsOf(kind, seededAccount(this, name).id),
      count
    );
  }
);

Then(
  'the entry of {string} in the location {string} should keep its dates without an invitation',
  async function (this: AgroWorld, email: string, location: string) {
    const locationId = this.namedIds.get(location);
    assert.exists(locationId, `No location ${location} was seeded`);
    const entry = await rawCollection('location_invited_emails').findOne({
      locationId: toMongoId(locationId),
      email
    });

    assert.exists(entry, `${email} is no longer an invited email`);
    assert.notProperty(entry, 'invitation');
    assert.instanceOf(entry.sentAt, Date);
    assert.instanceOf(entry.expiresAt, Date);
  }
);

Given('the account erasure has run', runAccountErasure);

When('the account erasure runs', runAccountErasure);

When(
  'the indexes of the migrated {string} collection are read',
  async function (this: AgroWorld, collection: string) {
    readIndexes.set(this, await rawCollection(collection).indexes());
  }
);

When(
  'the collections of the migrated database are listed',
  async function (this: AgroWorld) {
    const collections = await suite()
      .client.db()
      .listCollections({}, { nameOnly: true })
      .toArray();
    listedCollections.set(
      this,
      collections.map(({ name }) => name)
    );
  }
);

Then(
  'the migrated database should have no {string} collection',
  function (this: AgroWorld, collection: string) {
    const names = listedCollections.get(this);
    assert.exists(names, 'The collections were not listed');

    assert.notInclude(names, collection);
  }
);

Then(
  'the index {string} should expire documents after 90 days, the erasure deadline',
  function (this: AgroWorld, name: string) {
    const index = readIndexes.get(this)?.find((entry) => entry.name === name);
    assert.exists(index, `No index named ${name}`);

    assert.strictEqual(index.expireAfterSeconds, NINETY_DAYS_IN_SECONDS);
  }
);

Then(
  'the index {string} should cover the field {string}',
  function (this: AgroWorld, name: string, field: string) {
    const index = readIndexes.get(this)?.find((entry) => entry.name === name);
    assert.exists(index, `No index named ${name}`);

    assert.deepEqual(index.key, { [field]: 1 });
  }
);

Then(
  'the index {string} should remove documents at the instant of their {string}',
  function (this: AgroWorld, name: string, field: string) {
    const index = readIndexes.get(this)?.find((entry) => entry.name === name);
    assert.exists(index, `No index named ${name}`);

    assert.deepEqual(index.key, { [field]: 1 });
    assert.strictEqual(index.expireAfterSeconds, 0);
  }
);

Then(
  'the plant should still be stored as created and last edited by the erased gardener',
  async function (this: AgroWorld) {
    const { username } = signedInAccount(this);
    const metadata = await storedPlantMetadata(this);

    assert.strictEqual(metadata.createdBy, username);
    assert.strictEqual(metadata.updatedBy, username);
  }
);

Then(
  'the stored account {string} should be waiting to be deleted',
  async function (this: AgroWorld, email: string) {
    const { deletionRequestedAt } = await storedAccount(email);

    assert.instanceOf(deletionRequestedAt, Date);
  }
);

Then(
  'the stored account {string} should not be waiting to be deleted',
  async function (this: AgroWorld, email: string) {
    assert.notProperty(await storedAccount(email), 'deletionRequestedAt');
  }
);

Then(
  'the stored account {string} should have asked to be deleted at {string}',
  async function (this: AgroWorld, email: string, at: string) {
    const { deletionRequestedAt } = await storedAccount(email);

    assert.instanceOf(deletionRequestedAt, Date);
    assert.strictEqual(
      deletionRequestedAt.toISOString(),
      new Date(at).toISOString()
    );
  }
);

Then(
  'the signed-in gardener should hold no record in any personal data collection',
  async function (this: AgroWorld) {
    const counts = await recordsPerKind(signedInId(this));

    assert.deepEqual(
      counts,
      Object.fromEntries(ERASABLE_RECORD_KINDS.map((kind) => [kind, 0]))
    );
  }
);

Then(
  'the other gardener should still hold a record in every personal data collection',
  async function (this: AgroWorld) {
    const counts = await recordsPerKind(otherGardenerId(this));

    for (const kind of [...USER_OWNED_RECORD_KINDS, 'sessions']) {
      assert.isAbove(
        counts[kind] ?? 0,
        0,
        `The other gardener lost its ${kind}`
      );
    }
  }
);

Then(
  'the signed-in gardener should still hold {int} records in {string}',
  async function (this: AgroWorld, count: number, kind: string) {
    if (!isRecordKind(kind)) assert.fail(`Unknown record kind ${kind}`);

    assert.strictEqual(await recordsOf(kind, signedInId(this)), count);
  }
);

Then(
  'the signed-in account should no longer be stored',
  async function (this: AgroWorld) {
    assert.isNull(
      await rawCollection('users').findOne({
        _id: toMongoId(signedInId(this))
      })
    );
  }
);

Then(
  'the signed-in account should still be stored',
  async function (this: AgroWorld) {
    assert.exists(
      await rawCollection('users').findOne({
        _id: toMongoId(signedInId(this))
      })
    );
  }
);

Then(
  'the account stored with email {string} should have the id {string}',
  async function (this: AgroWorld, email: string, id: string) {
    const account = await storedAccount(email);

    assert.deepEqual(account._id, toMongoId(id));
  }
);
