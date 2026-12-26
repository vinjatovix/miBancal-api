import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import { getEnvs } from '../../../../../src/apps/agroApi/config/plugins/envs.plugin.js';
import { API_PREFIXES } from '../../../../../src/apps/agroApi/routes/shared/apiPrefixes.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import type { EncrypterTool } from '../../../../../src/Contexts/shared/plugins/index.js';
import { UserSessionMother } from '../../../../Contexts/Auth/domain/mothers/UserSessionMother.js';
import {
  buildRequest,
  decodeClaims,
  prepareRequest,
  rawCollection,
  signSession,
  storeSession,
  suite,
  tokenFor,
  tokenInResponse,
  type AgroWorld,
  type RawDocument,
  type Role,
  type SessionAccount,
  type SignedSession
} from './utils/index.js';

const SIGNED_IN_ROUTE = `${API_PREFIXES.users}/profile`;
const REFRESH_ROUTE = `${API_PREFIXES.auth}/refresh`;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const namedSessions = new WeakMap<AgroWorld, Map<string, SignedSession>>();

const sessionNamed = (world: AgroWorld, name: string): SignedSession => {
  const signed = namedSessions.get(world)?.get(name);
  assert.exists(signed, `No session ${name} in this scenario`);

  return signed;
};

const nameSession = (
  world: AgroWorld,
  name: string,
  signed: SignedSession
): void => {
  const sessions = namedSessions.get(world) ?? new Map<string, SignedSession>();
  namedSessions.set(world, sessions.set(name, signed));
};

const accountOf = (world: AgroWorld, email: string): SessionAccount => {
  const account = world.seededUsers.get(email);
  assert.exists(account, `No account was seeded with email ${email}`);

  return account;
};

const inAnHour = (): Date => new Date(Date.now() + 60 * MINUTE_MS);

type SessionFields = NonNullable<Parameters<typeof signSession>[2]>;

/** Opened `ageMs` ago and renewed until the last instant that it can reach. */
const renewedToItsLimit = (ageMs: number): SessionFields => {
  const openedAt = new Date(Date.now() - ageMs);

  return { openedAt, expiresAt: UserSessionMother.maximumOf(openedAt) };
};

const SESSION_STATES: Readonly<Record<string, () => SessionFields>> = {
  open: () => ({}),
  closed: () => ({ closedAt: new Date() }),
  // The token itself is still valid: only the stored session has expired.
  expired: () => ({
    expiresAt: new Date(Date.now() - MINUTE_MS),
    tokenExpiresAt: inAnHour()
  }),
  'almost 30 days old': () => renewedToItsLimit(30 * DAY_MS - 10 * MINUTE_MS),
  '30 days old': () => ({
    ...renewedToItsLimit(30 * DAY_MS + MINUTE_MS),
    tokenExpiresAt: inAnHour()
  })
};

Given(
  /^the account "([^"]*)" has a session "([^"]*)" that is (open|closed|expired|almost 30 days old|30 days old)$/,
  async function (this: AgroWorld, email: string, name: string, state: string) {
    const fields = SESSION_STATES[state]?.();
    assert.exists(fields, `Unknown session state ${state}`);
    const { container } = suite();
    const signed = await signSession(container, accountOf(this, email), fields);

    await storeSession(container, signed.session);
    nameSession(this, name, signed);
  }
);

Given(
  'the account {string} has a token {string} of a session that is not stored',
  async function (this: AgroWorld, email: string, name: string) {
    nameSession(
      this,
      name,
      await signSession(suite().container, accountOf(this, email))
    );
  }
);

Given(
  'the account {string} has a token {string} of a session of another account',
  async function (this: AgroWorld, email: string, name: string) {
    const { container, ids } = suite();
    const signed = await signSession(container, accountOf(this, email));

    await storeSession(
      container,
      UserSessionMother.create({
        id: signed.session.id,
        userId: ids.anotherUser
      })
    );
    nameSession(this, name, signed);
  }
);

Given(
  'the account {string} has a token {string} that names no session',
  async function (this: AgroWorld, email: string, name: string) {
    const { container } = suite();
    const { id, username } = accountOf(this, email);
    const { session } = await signSession(container, accountOf(this, email));
    const token = await container
      .resolve<EncrypterTool>('encrypter')
      .signToken({ id, email, username, roles: ['user'] }, inAnHour());
    assert.exists(token, 'Could not sign a token without a session');

    nameSession(this, name, { session, token });
  }
);

Given(
  'every session of {string} was closed at once',
  async function (this: AgroWorld, email: string) {
    const { matchedCount } = await rawCollection('users').updateOne(
      { email },
      { $set: { sessionGeneration: { number: 1 } } }
    );

    assert.strictEqual(matchedCount, 1, `No user stored as ${email}`);
  }
);

Given(
  'the stored session {string} cannot be read',
  async function (this: AgroWorld, name: string) {
    const { id } = sessionNamed(this, name).session;
    const { matchedCount } = await rawCollection('user_sessions').updateOne(
      { _id: toMongoId(id) },
      { $set: { generation: 'unreadable' } }
    );

    assert.strictEqual(matchedCount, 1, `The session ${name} is not stored`);
  }
);

Given(
  'the requests use the session {string}',
  function (this: AgroWorld, name: string) {
    this.loggedInToken = sessionNamed(this, name).token;
  }
);

const seededAccountId = (world: AgroWorld): string => {
  assert.exists(world.userId, 'No seeded account in this scenario');

  return world.userId;
};

Given('the account has an open session', async function (this: AgroWorld) {
  const { container } = suite();
  const id = seededAccountId(this);
  const user = await rawCollection('users').findOne({ _id: toMongoId(id) });
  assert.exists(user, `The account ${id} is not stored`);
  const signed = await signSession(container, {
    id,
    email: String(user.email),
    username: String(user.username),
    roles: user.roles as string[]
  });

  await storeSession(container, signed.session);
  this.loggedInToken = signed.token;
});

Given(
  'the stored roles of the account are now {string}',
  async function (this: AgroWorld, roles: string) {
    const { matchedCount } = await rawCollection('users').updateOne(
      { _id: toMongoId(seededAccountId(this)) },
      { $set: { roles: roles.split(',') } }
    );

    assert.strictEqual(matchedCount, 1);
  }
);

When('the account renews its session', async function (this: AgroWorld) {
  const response = await buildRequest({
    method: 'post',
    route: REFRESH_ROUTE,
    token: tokenFor(this, 'loggedIn')
  });
  const { token } = response.body as { token?: string };
  assert.strictEqual(response.status, 200);
  assert.exists(token, 'The renewal gave no token');

  this.loggedInToken = token;
});

When(
  'I send a POST {role} request to {string} without a body',
  function (this: AgroWorld, role: Role, route: string) {
    prepareRequest(this, { method: 'POST', route, role });
  }
);

const requestWithSession = (world: AgroWorld, name: string) =>
  buildRequest({
    method: 'get',
    route: SIGNED_IN_ROUTE,
    token: sessionNamed(world, name).token
  });

Then(
  'the session {string} should be served',
  async function (this: AgroWorld, name: string) {
    assert.strictEqual((await requestWithSession(this, name)).status, 200);
  }
);

Then(
  'the session {string} should be refused like an invalid token',
  async function (this: AgroWorld, name: string) {
    const response = await requestWithSession(this, name);

    assert.strictEqual(response.status, 401);
    assert.deepEqual(response.body, { message: 'Invalid token' });
  }
);

const storedSession = async (id: string): Promise<RawDocument> => {
  const session = await rawCollection('user_sessions').findOne({
    _id: toMongoId(id)
  });
  assert.exists(session, `The session ${id} is not stored`);

  return session;
};

Then(
  'the stored session {string} should hold its closing time',
  async function (this: AgroWorld, name: string) {
    const { id } = sessionNamed(this, name).session;

    assert.instanceOf((await storedSession(id)).closedAt, Date);
  }
);

Then(
  'the stored session {string} should be unchanged',
  async function (this: AgroWorld, name: string) {
    const { id, expiresAt, closedAt } = sessionNamed(this, name).session;
    const stored = await storedSession(id);

    assert.deepEqual(stored.expiresAt, expiresAt);
    assert.deepEqual(stored.closedAt, closedAt);
  }
);

const accountSessions = async (email: string): Promise<RawDocument[]> => {
  const user = await rawCollection('users').findOne({ email });
  assert.exists(user, `No user stored with email ${email}`);

  return rawCollection('user_sessions').find({ userId: user._id }).toArray();
};

Then(
  '{int} session(s) should be stored for {string}',
  async function (this: AgroWorld, count: number, email: string) {
    assert.lengthOf(await accountSessions(email), count);
  }
);

Then(
  'the auth token in the response should name the only session stored for {string}',
  async function (this: AgroWorld, email: string) {
    const { sid, exp } = decodeClaims(await tokenInResponse(this));
    const [session, ...others] = await accountSessions(email);
    assert.exists(session, `No session stored for ${email}`);

    assert.isEmpty(others);
    assert.deepEqual(session._id, toMongoId(String(sid)));
    assert.deepEqual(session.expiresAt, new Date(exp * 1000));
    // The expiry is cut to whole seconds.
    assert.closeTo(
      exp * 1000 - (session.openedAt as Date).getTime(),
      getEnvs().SESSION_LIFETIME_MS,
      1000
    );
    assert.sameMembers(Object.keys(session), [
      '_id',
      'userId',
      'generation',
      'openedAt',
      'expiresAt'
    ]);
  }
);

Then(
  'the auth token in the response should name the session {string} with a later expiry',
  async function (this: AgroWorld, name: string) {
    const { sid, exp } = decodeClaims(await tokenInResponse(this));
    const { id, expiresAt } = sessionNamed(this, name).session;
    const renewedExpiry = new Date(exp * 1000);

    assert.strictEqual(sid, id);
    assert.isAbove(renewedExpiry.getTime(), expiresAt.getTime());
    assert.deepEqual((await storedSession(id)).expiresAt, renewedExpiry);
  }
);

Then(
  'the auth token in the response should carry the roles {string}',
  async function (this: AgroWorld, roles: string) {
    const claims = decodeClaims(await tokenInResponse(this));

    assert.deepEqual(claims.roles, roles.split(','));
  }
);
