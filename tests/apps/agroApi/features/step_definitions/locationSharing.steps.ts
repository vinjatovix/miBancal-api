import { Given, Then, type DataTable } from '@cucumber/cucumber';
import { assert } from 'chai';

import { CropGrowthStatus } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  LocationSharingSeeder,
  type SeededInvitationState,
  type SeededUser,
  type SeededUserState
} from '../shared/seeders/index.js';
import {
  buildRequest,
  compareResponseObject,
  currentResponse,
  emailOf,
  gardenerNamed,
  idOf,
  interpolateJson,
  interpolateRoute,
  openSession,
  parseJsonObject,
  rawCollection,
  registerCropGroup,
  suite,
  type AgroWorld,
  type RawDocument
} from './utils/index.js';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const GARDEN_COLLECTIONS = [
  'locations',
  'greenhouses',
  'beds',
  'plant_instances',
  'seed_lots',
  'cultivation_log_entries',
  'reminders'
] as const;

type StoredGardens = Record<string, RawDocument[]>;

const recordedGardens = new WeakMap<AgroWorld, Map<string, StoredGardens>>();

const pairOf = (first: string, second: string): string =>
  `${first} and ${second}`;

const seeder = () => LocationSharingSeeder(suite().container);

const nameIn = (email: string): string => email.slice(0, email.indexOf('@'));

const currentPlantId = (world: AgroWorld): string => {
  assert.exists(world.plantId, 'Seed a family and a plant first');

  return world.plantId;
};

const seedGardener = async (
  world: AgroWorld,
  name: string,
  state: SeededUserState = 'active'
): Promise<SeededUser> => {
  const gardener = await suite().seeders.user.create({
    username: name,
    email: emailOf(name),
    state
  });
  world.seededUsers.set(gardener.email, gardener);
  world.namedIds.set(name, gardener.id);

  return gardener;
};

const sessionTokenOf = (gardener: SeededUser): Promise<string> =>
  openSession(suite().container, gardener);

const requestDeletion = async ({ id }: SeededUser): Promise<void> => {
  await rawCollection('users').updateOne(
    { _id: toMongoId(id) },
    { $set: { deletionRequestedAt: suite().clock.now() } }
  );
};

/** The records of both owners, whole, so that any change shows. */
const storedGardensOf = async (
  world: AgroWorld,
  names: readonly string[]
): Promise<StoredGardens> => {
  const owners = names.map((name) => toMongoId(gardenerNamed(world, name).id));
  const entries = await Promise.all(
    GARDEN_COLLECTIONS.map(
      async (collection) =>
        [
          collection,
          await rawCollection(collection)
            .find({ userId: { $in: owners } })
            .sort({ _id: 1 })
            .toArray()
        ] as const
    )
  );

  return {
    ...Object.fromEntries(entries),
    outbox: await rawCollection('outbox')
      .find({
        'payload.ownerId': {
          $in: names.map((name) => gardenerNamed(world, name).id)
        }
      })
      .sort({ _id: 1 })
      .toArray()
  };
};

Given(
  'the gardener {string} has an activated account',
  async function (this: AgroWorld, name: string) {
    await seedGardener(this, name);
  }
);

Given(
  'the gardener {string} has an account that is not activated',
  async function (this: AgroWorld, name: string) {
    await seedGardener(this, name, 'pending');
  }
);

Given(
  'the gardener {string} has an account and asked to be deleted',
  async function (this: AgroWorld, name: string) {
    await requestDeletion(await seedGardener(this, name));
  }
);

Given(
  'the gardener {string} is signed in',
  async function (this: AgroWorld, name: string) {
    const gardener = gardenerNamed(this, name);

    this.loggedInToken = await sessionTokenOf(gardener);
    this.loggedInEmail = gardener.email;
  }
);

Given(
  'the gardener {string} has a location named {string}',
  async function (this: AgroWorld, owner: string, name: string) {
    this.namedIds.set(
      name,
      await seeder().location(gardenerNamed(this, owner), name)
    );
  }
);

Given(
  'the location {string} has a greenhouse named {string}',
  async function (this: AgroWorld, location: string, name: string) {
    this.namedIds.set(
      name,
      await seeder().greenhouse(idOf(this, location), name)
    );
  }
);

Given(
  'the location {string} has a bed named {string}',
  async function (this: AgroWorld, location: string, name: string) {
    this.namedIds.set(name, await seeder().bed(idOf(this, location), name));
  }
);

Given(
  'the location {string} has a bed named {string} at {int}, {int}',
  async function (
    this: AgroWorld,
    location: string,
    name: string,
    x: number,
    y: number
  ) {
    this.namedIds.set(
      name,
      await seeder().bed(idOf(this, location), name, { x, y })
    );
  }
);

Given(
  'the bed {string} has a crop named {string} of the plant at {int}, {int}',
  async function (
    this: AgroWorld,
    bed: string,
    name: string,
    x: number,
    y: number
  ) {
    this.namedIds.set(
      name,
      await seeder().crop(idOf(this, bed), currentPlantId(this), { x, y })
    );
  }
);

Given(
  'the bed {string} has a crop named {string} of the catalog plant {string}',
  async function (this: AgroWorld, bed: string, name: string, plant: string) {
    this.namedIds.set(
      name,
      await seeder().crop(idOf(this, bed), idOf(this, plant))
    );
  }
);

const GROWTH_STATUSES: readonly string[] = Object.values(CropGrowthStatus);

const isGrowthStatus = (value: string): value is CropGrowthStatus =>
  GROWTH_STATUSES.includes(value);

type CropGroup = {
  bed: string;
  plantId: string;
  count: number;
  growthStatus: string;
  group: string;
};

/** Each crop is `<group>.<n>`, and the name of the group stands for all. */
const seedCropGroup = async (
  world: AgroWorld,
  { bed, plantId, count, growthStatus, group }: CropGroup
): Promise<void> => {
  if (!isGrowthStatus(growthStatus)) {
    assert.fail(`Unknown growth status "${growthStatus}"`);
  }
  const ids = await seeder().crops(
    idOf(world, bed),
    plantId,
    growthStatus,
    count
  );
  const names = ids.map((_id, index) => `${group}.${index + 1}`);

  names.forEach((name, index) => {
    world.namedIds.set(name, ids[index] ?? '');
  });
  registerCropGroup(world, group, names);
};

Given(
  'the bed {string} has {int} {word} crop(s) of the plant called {string}',
  async function (
    this: AgroWorld,
    bed: string,
    count: number,
    growthStatus: string,
    group: string
  ) {
    const plantId = currentPlantId(this);
    await seedCropGroup(this, { bed, plantId, count, growthStatus, group });
  }
);

Given(
  'the bed {string} has {int} {word} crop(s) of the plant {string} called {string}',
  async function (
    this: AgroWorld,
    bed: string,
    count: number,
    growthStatus: string,
    plant: string,
    group: string
  ) {
    const plantId = idOf(this, plant);
    await seedCropGroup(this, { bed, plantId, count, growthStatus, group });
  }
);

const seedMovedCrop = async (
  world: AgroWorld,
  name: string,
  table: DataTable,
  harvestedOn?: string
): Promise<void> => {
  const stays = table.hashes().map(({ bed = '', since }) => ({
    bedId: idOf(world, bed),
    ...(since && { since })
  }));

  world.namedIds.set(
    name,
    await seeder().movedCrop(stays, currentPlantId(world), harvestedOn)
  );
};

Given(
  'the gardener {string} has a bed named {string} without a location',
  async function (this: AgroWorld, owner: string, name: string) {
    this.namedIds.set(
      name,
      await seeder().bedWithoutLocation(gardenerNamed(this, owner), name)
    );
  }
);

Given(
  'the crop {string} of the plant stood in these beds:',
  async function (this: AgroWorld, name: string, table: DataTable) {
    await seedMovedCrop(this, name, table);
  }
);

Given(
  'the crop {string} of the plant was harvested on {string} after it stood in these beds:',
  async function (
    this: AgroWorld,
    name: string,
    day: string,
    table: DataTable
  ) {
    await seedMovedCrop(this, name, table, day);
  }
);

Given(
  'the bed {string} moved to the location {string}',
  async function (this: AgroWorld, bed: string, location: string) {
    await seeder().moveBed(idOf(this, bed), idOf(this, location));
  }
);

Given(
  'the gardener {string} has a seed lot named {string} of the plant',
  async function (this: AgroWorld, owner: string, name: string) {
    this.namedIds.set(
      name,
      await seeder().seedLot(gardenerNamed(this, owner), currentPlantId(this))
    );
  }
);

Given(
  'the gardener {string} edits the location {string}',
  async function (this: AgroWorld, editor: string, location: string) {
    await seeder().access(idOf(this, location), gardenerNamed(this, editor).id);
  }
);

Given(
  'the gardener {string} no longer edits the location {string}',
  async function (this: AgroWorld, editor: string, location: string) {
    await seeder().endedAccess(
      idOf(this, location),
      gardenerNamed(this, editor).id
    );
  }
);

/** For someone who edits it so far; the step above gives and ends the access. */
Given(
  'the gardener {string} stopped editing the location {string}',
  async function (this: AgroWorld, editor: string, location: string) {
    await seeder().stoppedAccess(
      idOf(this, location),
      gardenerNamed(this, editor).id
    );
  }
);

Given(
  '{int} other gardeners edit the location {string}',
  async function (this: AgroWorld, count: number, location: string) {
    for (let index = 1; index <= count; index += 1) {
      const { id } = await seedGardener(this, `editor-${index}`);
      await seeder().access(idOf(this, location), id);
    }
  }
);

Given(
  'the location {string} invited {string}, which has no account',
  async function (this: AgroWorld, location: string, email: string) {
    this.namedIds.set(
      email,
      await seeder().invitedEmail(
        idOf(this, location),
        email,
        suite().clock.now()
      )
    );
  }
);

Given(
  'the gardener {string} has a(n) {word} invitation {string} to the location {string}',
  async function (
    this: AgroWorld,
    guest: string,
    state: SeededInvitationState,
    name: string,
    location: string
  ) {
    assert.include(['pending', 'declined', 'expired'], state);
    const { id, email } = gardenerNamed(this, guest);
    this.namedIds.set(
      name,
      await seeder().invitedEmail(
        idOf(this, location),
        email,
        suite().clock.now(),
        { accountId: id, state }
      )
    );
  }
);

const INVITED_EMAIL_STATES: Readonly<
  Record<
    string,
    { account?: SeededUserState; entry?: SeededInvitationState | 'accountless' }
  >
> = {
  'an active account': { account: 'active' },
  'an account that is not activated': { account: 'pending' },
  'no account': {},
  'a pending invitation': { account: 'active', entry: 'pending' },
  'a declined invitation': { account: 'active', entry: 'declined' },
  'an earlier request without an account': { entry: 'accountless' },
  'an expired invitation': { account: 'active', entry: 'expired' }
};

Given(
  /^the email "([^"]+)" has an account that asked to be deleted for the location "[^"]+"$/,
  async function (this: AgroWorld, email: string) {
    await requestDeletion(await seedGardener(this, nameIn(email)));
  }
);

Given(
  /^the email "([^"]+)" has (an? (?:active account|account that is not activated|pending invitation|declined invitation|earlier request without an account|expired invitation)|no account) for the location "([^"]+)"$/,
  async function (
    this: AgroWorld,
    email: string,
    stateName: string,
    location: string
  ) {
    const state = INVITED_EMAIL_STATES[stateName];
    assert.exists(state, `Unknown state of an email: ${stateName}`);
    const account =
      state.account && (await seedGardener(this, nameIn(email), state.account));
    if (state.entry === undefined) return;

    await seeder().invitedEmail(
      idOf(this, location),
      email,
      suite().clock.now(),
      state.entry === 'accountless' || account === undefined
        ? undefined
        : { accountId: account.id, state: state.entry }
    );
  }
);

const deleteInvitation = async (
  world: AgroWorld,
  name: string
): Promise<void> => {
  const { deletedCount } = await rawCollection(
    'location_invited_emails'
  ).deleteOne({ 'invitation.id': toMongoId(idOf(world, name)) });
  assert.strictEqual(deletedCount, 1, `No stored invitation ${name}`);
};

Given(
  'the invitation {string} was withdrawn',
  async function (this: AgroWorld, name: string) {
    await deleteInvitation(this, name);
  }
);

Given(
  'the gardener {string} accepted the invitation {string} to the location {string}',
  async function (
    this: AgroWorld,
    guest: string,
    name: string,
    location: string
  ) {
    await deleteInvitation(this, name);
    await seeder().access(idOf(this, location), gardenerNamed(this, guest).id);
  }
);

Given(
  'the gardener {string} asked for {int} invitation(s) {int} hour(s) ago',
  async function (
    this: AgroWorld,
    owner: string,
    count: number,
    hours: number
  ) {
    const _id = toMongoId(gardenerNamed(this, owner).id);
    const at = new Date(suite().clock.now().getTime() - hours * HOUR_MS);
    const quotas = rawCollection('location_invitation_quotas');
    const stored = await quotas.findOne<{ requestedAt: Date[] }>({ _id });
    const requestedAt = [
      ...(stored?.requestedAt ?? []),
      ...Array.from({ length: count }, () => at)
    ].sort((a, b) => b.getTime() - a.getTime());
    const latest = requestedAt[0] ?? at;

    await quotas.replaceOne(
      { _id },
      { requestedAt, expiresAt: new Date(latest.getTime() + DAY_MS) },
      { upsert: true }
    );
  }
);

Given(
  'the stored gardens of {string} and {string} are recorded',
  async function (this: AgroWorld, first: string, second: string) {
    const recorded =
      recordedGardens.get(this) ?? new Map<string, StoredGardens>();
    recorded.set(
      pairOf(first, second),
      await storedGardensOf(this, [first, second])
    );
    recordedGardens.set(this, recorded);
  }
);

Then(
  'the stored gardens of {string} and {string} should be unchanged',
  async function (this: AgroWorld, first: string, second: string) {
    const recorded = recordedGardens.get(this)?.get(pairOf(first, second));
    assert.exists(recorded, 'No stored gardens were recorded');

    assert.deepEqual(await storedGardensOf(this, [first, second]), recorded);
  }
);

Then(
  'the gardener {string} should hold {int} pending invitation(s) to the location {string}',
  async function (
    this: AgroWorld,
    guest: string,
    count: number,
    location: string
  ) {
    const stored = await rawCollection(
      'location_invited_emails'
    ).countDocuments({
      locationId: toMongoId(idOf(this, location)),
      'invitation.accountId': toMongoId(gardenerNamed(this, guest).id),
      'invitation.status': 'pending'
    });

    assert.strictEqual(stored, count);
  }
);

Then(
  'the invitation {string} should be stored as {word}',
  async function (this: AgroWorld, name: string, status: string) {
    const stored = await rawCollection('location_invited_emails').findOne<{
      invitation: { status: string };
    }>({ 'invitation.id': toMongoId(idOf(this, name)) });

    assert.strictEqual(stored?.invitation.status, status);
  }
);

Then(
  'the invited email {string} of the location {string} should have been sent just now',
  async function (this: AgroWorld, email: string, location: string) {
    const stored = await rawCollection('location_invited_emails').findOne<{
      sentAt: Date;
      expiresAt: Date;
    }>({ locationId: toMongoId(idOf(this, location)), email });
    assert.exists(stored, `${email} is not stored`);

    assert.closeTo(
      stored.sentAt.getTime(),
      suite().clock.now().getTime(),
      MINUTE_MS
    );
    assert.strictEqual(
      stored.expiresAt.getTime() - stored.sentAt.getTime(),
      7 * DAY_MS
    );
  }
);

Then(
  'the location {string} should have {int} stored editor(s)',
  async function (this: AgroWorld, location: string, count: number) {
    const stored = await rawCollection('location_accesses').countDocuments({
      locationId: toMongoId(idOf(this, location))
    });

    assert.strictEqual(stored, count);
  }
);

Then(
  'the location {string} should have {int} stored invited email(s)',
  async function (this: AgroWorld, location: string, count: number) {
    const stored = await rawCollection(
      'location_invited_emails'
    ).countDocuments({ locationId: toMongoId(idOf(this, location)) });

    assert.strictEqual(stored, count);
  }
);

Then(
  'the gardener {string} should have {int} counted invitation request(s)',
  async function (this: AgroWorld, owner: string, count: number) {
    const stored = await rawCollection('location_invitation_quotas').findOne<{
      requestedAt: Date[];
    }>({ _id: toMongoId(gardenerNamed(this, owner).id) });

    assert.lengthOf(stored?.requestedAt ?? [], count);
  }
);

const RECORD_COLLECTIONS: Readonly<Record<string, string>> = {
  location: 'locations',
  greenhouse: 'greenhouses',
  bed: 'beds',
  crop: 'plant_instances',
  lot: 'seed_lots'
};

const storedRecord = async (
  world: AgroWorld,
  kind: string,
  name: string
): Promise<RawDocument> => {
  const collection = RECORD_COLLECTIONS[kind];
  assert.exists(collection, `Unknown kind of record: ${kind}`);
  const record = await rawCollection(collection).findOne({
    _id: toMongoId(world.namedIds.get(name) ?? name)
  });
  assert.exists(record, `The ${kind} ${name} is not stored`);

  return record;
};

const readAs = async (
  world: AgroWorld,
  name: string,
  route: string
): Promise<Record<string, unknown>> => {
  const response = await buildRequest({
    method: 'get',
    route: interpolateRoute(route, world.placeholders()),
    token: await sessionTokenOf(gardenerNamed(world, name))
  }).expect(200);

  return response.body as Record<string, unknown>;
};

const withoutPermission = ({
  permission: _permission,
  ownerUsername: _ownerUsername,
  ...content
}: Record<string, unknown>): Record<string, unknown> => content;

Given(
  'the gardener {string} is the user of the shared tests',
  function (this: AgroWorld, name: string) {
    const { ids, usernames } = suite();
    this.namedIds.set(name, ids.user);
    this.seededUsers.set(emailOf(name), {
      id: ids.user,
      username: usernames.user,
      email: emailOf(name)
    } as SeededUser);
  }
);

Then(
  'the stored {word} {string} should belong to {string} and name {string} as its last editor',
  async function (
    this: AgroWorld,
    kind: string,
    name: string,
    owner: string,
    author: string
  ) {
    const { userId, metadata } = await storedRecord(this, kind, name);

    assert.strictEqual(
      fromMongoId(userId as RawDocument['_id']),
      gardenerNamed(this, owner).id
    );
    assert.strictEqual(
      (metadata as { updatedBy: string }).updatedBy,
      gardenerNamed(this, author).username
    );
  }
);

Then(
  'the stored {word} {string} should be deleted but kept',
  async function (this: AgroWorld, kind: string, name: string) {
    const { deletedAt, removedAt } = await storedRecord(this, kind, name);

    assert.exists(deletedAt ?? removedAt, `The ${kind} ${name} is active`);
  }
);

Then(
  'the gardener {string} should read the same garden from {string}',
  async function (this: AgroWorld, name: string, route: string) {
    const { body } = (await currentResponse(this)) as {
      body: Record<string, unknown>;
    };

    assert.deepEqual(
      withoutPermission(await readAs(this, name, route)),
      withoutPermission(body)
    );
  }
);

Then(
  'the gardener {string} should read from {string} a body containing',
  async function (
    this: AgroWorld,
    name: string,
    route: string,
    docString: string
  ) {
    const body = await readAs(this, name, route);
    const expected = parseJsonObject(
      interpolateJson(docString, this.placeholders())
    ) as Record<string, unknown>;

    assert.isTrue(
      compareResponseObject(body, expected),
      `${JSON.stringify(body)} does not contain ${docString}`
    );
  }
);

Then(
  'the gardener {string} should find an empty list in {string}',
  async function (this: AgroWorld, name: string, route: string) {
    const { data } = await readAs(this, name, route);

    assert.deepEqual(data, []);
  }
);

Then(
  'the gardener {string} should get a {int} from {string}',
  async function (
    this: AgroWorld,
    name: string,
    status: number,
    route: string
  ) {
    await buildRequest({
      method: 'get',
      route: interpolateRoute(route, this.placeholders()),
      token: await sessionTokenOf(gardenerNamed(this, name))
    }).expect(status);
  }
);

type ListPageBody = {
  data: Array<{ id: string }>;
  pagination: { nextCursor?: string; totalPages?: number };
};

const queryOfNextPage = (
  { pagination }: ListPageBody,
  page: number
): string | undefined => {
  if (pagination.nextCursor !== undefined) {
    return `pagination[cursor]=${pagination.nextCursor}`;
  }

  return page < (pagination.totalPages ?? 0)
    ? `pagination[page]=${page + 1}`
    : undefined;
};

Then(
  'the gardener {string} should read {string} in order from {string} in pages of {int}',
  async function (
    this: AgroWorld,
    reader: string,
    names: string,
    route: string,
    limit: number
  ) {
    const read: string[] = [];
    let page = 1;
    let query: string | undefined = `pagination[limit]=${limit}`;

    while (query !== undefined) {
      const body = (await readAs(
        this,
        reader,
        `${route}?${query}`
      )) as unknown as ListPageBody;
      assert.isAtMost(body.data.length, limit);
      read.push(...body.data.map(({ id }) => id));
      const next = queryOfNextPage(body, page);
      query =
        next === undefined ? undefined : `pagination[limit]=${limit}&${next}`;
      page += 1;
    }

    assert.deepEqual(
      read,
      names.split(', ').map((name) => idOf(this, name))
    );
  }
);

Then(
  'the listed items should be marked as:',
  async function (this: AgroWorld, table: DataTable) {
    const { data } = (await currentResponse(this)).body as {
      data: Array<{ id: string; permission?: string; locationId?: string }>;
    };

    assert.deepEqual(
      data.map(({ id, permission, locationId }) => ({
        id,
        permission,
        locationId
      })),
      table.hashes().map(({ name = '', permission, location }) => ({
        id: idOf(this, name),
        permission,
        locationId: location ? idOf(this, location) : undefined
      }))
    );
  }
);

Then(
  'the response body should hold the id of {string}',
  async function (this: AgroWorld, name: string) {
    assert.include(
      JSON.stringify((await currentResponse(this)).body),
      idOf(this, name)
    );
  }
);

Then(
  'the response body should not hold the id of {string}',
  async function (this: AgroWorld, name: string) {
    assert.notInclude(
      JSON.stringify((await currentResponse(this)).body),
      idOf(this, name)
    );
  }
);

Then(
  'the response body should identify none of {string}',
  async function (this: AgroWorld, names: string) {
    const body = JSON.stringify((await currentResponse(this)).body);

    for (const name of names.split(', ')) {
      assert.notInclude(body, idOf(this, name));
      assert.notInclude(body, name);
    }
  }
);

Then(
  'the listed ids should be exactly those of {string}',
  async function (this: AgroWorld, names: string) {
    const { body } = (await currentResponse(this)) as {
      body: Array<{ id: string }> | { data: Array<{ id: string }> };
    };
    const items = Array.isArray(body) ? body : body.data;
    const expected = names === '' ? [] : names.split(', ');

    assert.sameMembers(
      items.map(({ id }) => id),
      expected.map((name) => idOf(this, name))
    );
  }
);

Then(
  'the cultivation log of {string} should hold {int} entry/entries',
  async function (this: AgroWorld, name: string, count: number) {
    const stored = await rawCollection(
      'cultivation_log_entries'
    ).countDocuments({ userId: toMongoId(gardenerNamed(this, name).id) });

    assert.strictEqual(stored, count);
  }
);

Given(
  'the bed {string} is the current bed',
  function (this: AgroWorld, name: string) {
    this.bedId = idOf(this, name);
  }
);

Then(
  'the history should hold only the crops of {string}',
  async function (this: AgroWorld, names: string) {
    const { data } = (await currentResponse(this)).body as {
      data: Array<{ plantInstanceId: string }>;
    };

    assert.sameMembers(
      data.map(({ plantInstanceId }) => plantInstanceId),
      names === '' ? [] : names.split(', ').map((name) => idOf(this, name))
    );
  }
);

Given(
  'the access of {string} to the location {string} is named {string}',
  async function (
    this: AgroWorld,
    editor: string,
    location: string,
    name: string
  ) {
    const access = await rawCollection('location_accesses').findOne({
      locationId: toMongoId(idOf(this, location)),
      editorId: toMongoId(gardenerNamed(this, editor).id)
    });
    assert.exists(access, `${editor} does not edit ${location}`);

    this.namedIds.set(name, fromMongoId(access._id));
  }
);

Given(
  'the invited email {string} of the location {string} is {word} and named {string}',
  async function (
    this: AgroWorld,
    email: string,
    location: string,
    state: SeededInvitationState | 'accountless',
    name: string
  ) {
    const locationId = idOf(this, location);
    const invitation =
      state === 'accountless'
        ? undefined
        : { accountId: (await seedGardener(this, nameIn(email))).id, state };
    await seeder().invitedEmail(
      locationId,
      email,
      suite().clock.now(),
      invitation
    );
    const entry = await rawCollection('location_invited_emails').findOne({
      locationId: toMongoId(locationId),
      email
    });
    assert.exists(entry, `${email} is not stored`);

    this.namedIds.set(name, fromMongoId(entry._id));
  }
);
