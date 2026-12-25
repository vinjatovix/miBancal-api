import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import { API_PREFIXES } from '../../../../../src/apps/agroApi/routes/shared/apiPrefixes.js';
import type { AuthRepository } from '../../../../../src/Contexts/Auth/domain/repositories/interfaces/AuthRepository.js';
import { UserRoles } from '../../../../../src/Contexts/Auth/domain/value-objects/UserRoles.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { UserMother } from '../../../../Contexts/Auth/domain/mothers/UserMother.js';
import {
  currentResponse,
  prepareRequest,
  rawCollection,
  suite,
  type AgroWorld
} from './utils/index.js';

const LOOKUP_ROUTE = `${API_PREFIXES.users}/lookup`;
const TERMS_KEYS = new Set([
  'termsAcceptance',
  'acceptedTermsVersion',
  'acceptedAt'
]);

const keysAtAnyDepth = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(keysAtAnyDepth);
  if (value === null || typeof value !== 'object') return [];

  return Object.entries(value).flatMap(([key, nested]) => [
    key,
    ...keysAtAnyDepth(nested)
  ]);
};

const authRepository = (): AuthRepository =>
  suite().container.resolve<AuthRepository>('authRepository');

const seedTarget = async (
  world: AgroWorld,
  roles: string[],
  { withTermsAcceptance = false }: { withTermsAcceptance?: boolean } = {}
): Promise<void> => {
  const created = UserMother.create({
    roles: new UserRoles(roles),
    emailValidated: true
  });
  const user = withTermsAcceptance
    ? UserMother.withTermsAcceptance(created)
    : created;
  const outcome = await authRepository().create(user);
  assert.strictEqual(
    outcome,
    'created',
    `Could not seed the target account ${user.email.value}`
  );
  world.userId = user.id;
  world.targetEmail = user.email.value;
  world.targetUsername = user.username.value;
};

const lookup = (
  world: AgroWorld,
  query: string,
  role?: 'admin' | 'user'
): void => {
  prepareRequest(world, {
    method: 'GET',
    route: LOOKUP_ROUTE,
    ...(role === undefined ? {} : { role }),
    query,
    conditional: true
  });
};

Given('a user-only account exists', async function (this: AgroWorld) {
  await seedTarget(this, ['user']);
});

Given(
  'a user-only account with a terms acceptance exists',
  async function (this: AgroWorld) {
    await seedTarget(this, ['user'], { withTermsAcceptance: true });
  }
);

Then(
  'the response body should hold no terms acceptance',
  async function (this: AgroWorld) {
    const keys = keysAtAnyDepth((await currentResponse(this)).body);

    assert.isEmpty(keys.filter((key) => TERMS_KEYS.has(key)));
  }
);

Given('a collaborator account exists', async function (this: AgroWorld) {
  await seedTarget(this, ['user', 'collaborator']);
});

Given(
  'the acting administrator is the only administrator',
  async function (this: AgroWorld) {
    const { ids } = suite();
    assert.strictEqual(
      await authRepository().countByRole('admin'),
      1,
      'The acting administrator is not the only one'
    );
    // The suite signs it without the base role that a role change demands.
    await rawCollection('users').updateOne(
      { _id: toMongoId(ids.admin) },
      { $set: { roles: ['user', 'admin'] } }
    );
    this.userId = ids.admin;
  }
);

Given(
  'an administrator account exists alongside another administrator',
  async function (this: AgroWorld) {
    await seedTarget(this, ['user', 'admin']);
  }
);

When(
  'I look up the account by its email as an administrator',
  function (this: AgroWorld) {
    assert.exists(this.targetEmail, 'No seeded account in this scenario');
    lookup(
      this,
      `email=${encodeURIComponent(this.targetEmail ?? '')}`,
      'admin'
    );
  }
);

When(
  'I look up the account by its username as an administrator',
  function (this: AgroWorld) {
    assert.exists(this.targetUsername, 'No seeded account in this scenario');
    lookup(
      this,
      `username=${encodeURIComponent(this.targetUsername ?? '')}`,
      'admin'
    );
  }
);

When(
  'I look up by email and username as an administrator',
  function (this: AgroWorld) {
    lookup(
      this,
      `email=${encodeURIComponent(
        this.targetEmail ?? 'someone@example.com'
      )}&username=${encodeURIComponent(this.targetUsername ?? 'someone')}`,
      'admin'
    );
  }
);

When(
  'I look up a value no account holds as an administrator',
  function (this: AgroWorld) {
    lookup(this, 'email=nobody@example.com', 'admin');
  }
);
