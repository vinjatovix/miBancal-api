import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';
import type { Document } from 'mongodb';

import { createBedId } from '../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { createCultivationLogEntryId } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import {
  CULTIVATION_LOG_SCOPES,
  CULTIVATION_LOG_TYPES,
  type CultivationLogPosition
} from '../../../../../src/Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import type { CultivationLogEntryRepository } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import { ReportedWork } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/value-objects/ReportedWork.js';
import type { MongoCultivationLogEntryDocument } from '../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/types/MongoCultivationLogEntryDocument.js';
import { cultivationLogEntryPersistenceMapper } from '../../../../../src/Contexts/Agro/CultivationLogs/mappers/cultivationLogEntryPersistenceMapper.js';
import type { PlantInstanceRepository } from '../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { createUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoOutboxRepository } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoOutboxRepository.js';
import { requireOneOf } from '../../../../../src/shared/domain/utils/requireOneOf.js';
import {
  CultivationLogEntryMother,
  type EntryOverrides
} from '../../../../Contexts/Agro/CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  buildRequest,
  currentResponse,
  gardenerNamed,
  interpolateJson,
  interpolateRoute,
  prepareRequest,
  rawCollection,
  storedBed,
  suite,
  tokenFor,
  whenGiven,
  type AgroWorld,
  type SuiteRole
} from './utils/index.js';

const seededEntries = new WeakMap<AgroWorld, Document[]>();

const named = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  assert.exists(id, `Nothing named ${name} was seeded`);

  return id;
};

const storedEntries = (): Promise<Document[]> =>
  rawCollection('cultivation_log_entries').find().sort({ _id: 1 }).toArray();

const LOG_PATH = '/api/v1/cultivation-log-entries';

const repository = (): CultivationLogEntryRepository =>
  suite().container.resolve<CultivationLogEntryRepository>(
    'cultivationLogEntryRepository'
  );

const store = async (
  world: AgroWorld,
  entries: readonly CultivationLogEntry[]
): Promise<void> => {
  for (const entry of entries) await repository().create(entry);

  seededEntries.set(world, await storedEntries());
};

/** Id of what the scenario calls `name`, given to it on first use. */
const idCalled = (
  world: AgroWorld,
  name: string,
  id: string = random.uuid()
): string => {
  const known = world.placeholders()[name];
  if (known !== undefined) return known;

  world.namedIds.set(name, id);
  return id;
};

const namesIn = (list: string): string[] =>
  list.split(',').map((name) => name.trim());

const idIn = (world: AgroWorld, reference: string): string =>
  interpolateRoute(reference, world.placeholders());

const storedEntry = async (id: string): Promise<CultivationLogEntry> => {
  const document = await rawCollection('cultivation_log_entries').findOne({
    _id: toMongoId(id)
  });
  assert.exists(document, `Cultivation log entry ${id} is not stored`);

  return cultivationLogEntryPersistenceMapper.fromMongoDocument(
    document as unknown as MongoCultivationLogEntryDocument
  );
};

/**
 * One row of a log: `name`, `type` and `scope`, the rest when it matters. A set
 * names its `crops` as `c1, c2`; a handed-over container, those it `held`.
 */
const entryFromRow = (
  world: AgroWorld,
  owner: SuiteRole,
  row: Record<string, string>
): CultivationLogEntry => {
  const { name, type, scope, id, date, recordedAt, bed, crop, crops } = row;
  assert.exists(name, 'An entry of the log needs a name');
  const overrides: EntryOverrides = {
    id: idCalled(world, name, id),
    userId: suite().ids[owner],
    ...(date && { date }),
    ...(recordedAt && { recordedAt: new Date(recordedAt) }),
    ...(bed && { bedId: idCalled(world, bed) }),
    ...(crop && { plantInstanceId: idCalled(world, crop) }),
    ...whenGiven(crops, (list) => ({
      plantInstanceIds: namesIn(list).map((planted) => idCalled(world, planted))
    })),
    ...whenGiven(row.held, (list) => ({
      cropsSnapshot: namesIn(list).map((planted) => ({
        plantInstanceId: idCalled(world, planted),
        plantId: random.uuid()
      }))
    }))
  };

  return CultivationLogEntryMother.of(
    {
      type: requireOneOf(CULTIVATION_LOG_TYPES, type ?? 'watering', 'type'),
      scope: requireOneOf(CULTIVATION_LOG_SCOPES, scope ?? 'bed', 'scope')
    },
    overrides
  );
};

const scopeOfRow = ({ crop, crops }: Record<string, string>) => {
  if (crops) return 'crops';

  return crop ? 'instance' : 'bed';
};

const idsNamed = (world: AgroWorld, names: string): string[] =>
  namesIn(names).map((name) => named(world, name));

const assertStoredFor = async (
  world: AgroWorld,
  id: string,
  owner: string,
  author: string
): Promise<void> => {
  const entry = await storedEntry(id);

  assert.strictEqual(entry.userId, gardenerNamed(world, owner).id);
  assert.strictEqual(entry.recordedBy, gardenerNamed(world, author).username);
};

/**
 * One row of a shared log. An empty `author`, `location` or `origin` is a field
 * that the stored entry lacks.
 */
const sharedEntryFromRow = (
  world: AgroWorld,
  owner: string,
  row: Record<string, string>
): CultivationLogEntry => {
  const { name = '', type, bed = '', crop, crops } = row;
  const bedId = named(world, bed);

  return CultivationLogEntryMother.of(
    {
      type: requireOneOf(CULTIVATION_LOG_TYPES, type || 'watering', 'type'),
      scope: scopeOfRow(row)
    },
    {
      id: idCalled(world, name),
      userId: gardenerNamed(world, owner).id,
      bedId,
      bedName: bed,
      ...whenGiven(row.location, (location) => ({
        locationId: named(world, location),
        locationName: location
      })),
      ...whenGiven(row.from, (from) => ({
        originBedName: from,
        details: { fromBedId: named(world, from), toBedId: bedId }
      })),
      ...whenGiven(row.nursery, (nursery) => ({ details: { nursery } })),
      ...whenGiven(row.origin, (origin) => ({
        originLocationId: named(world, origin),
        originLocationName: origin
      })),
      ...whenGiven(crop, (planted) => ({
        plantInstanceId: named(world, planted)
      })),
      ...whenGiven(crops, (list) => ({
        plantInstanceIds: idsNamed(world, list)
      })),
      ...whenGiven(row.author, (author) => ({
        recordedBy: gardenerNamed(world, author).username
      })),
      ...whenGiven(row.date, (date) => ({ date })),
      ...whenGiven(row.recordedAt, (at) => ({ recordedAt: new Date(at) })),
      ...whenGiven(row.notes, (notes) => ({ notes }))
    },
    'minimum'
  );
};

const storeRows = (
  world: AgroWorld,
  owner: SuiteRole,
  table: DataTable
): Promise<void> =>
  store(
    world,
    table.hashes().map((row) => entryFromRow(world, owner, row))
  );

Given(
  'the cultivation log of the user holds:',
  async function (this: AgroWorld, table: DataTable) {
    await storeRows(this, 'user', table);
  }
);

Given(
  'the cultivation log of another user holds:',
  async function (this: AgroWorld, table: DataTable) {
    await storeRows(this, 'anotherUser', table);
  }
);

Given(
  'the cultivation log of the gardener {string} holds:',
  async function (this: AgroWorld, owner: string, table: DataTable) {
    await store(
      this,
      table.hashes().map((row) => sharedEntryFromRow(this, owner, row))
    );
  }
);

Given(
  'the cultivation log of the user holds {int} entries over {int} days',
  async function (this: AgroWorld, count: number, days: number) {
    await store(
      this,
      Array.from({ length: count }, (_, index) =>
        CultivationLogEntryMother.forBed({
          userId: suite().ids.user,
          date: `2026-11-${String((index % days) + 1).padStart(2, '0')}`
        })
      )
    );
  }
);

Given(
  'a cultivation log entry {string} of the user was recorded and deleted',
  async function (this: AgroWorld, name: string) {
    const entry = CultivationLogEntryMother.forBed({
      id: idCalled(this, name),
      userId: suite().ids.user
    });
    await repository().create(entry);
    await repository().deleteOwned(entry.id, entry.userId);
  }
);

type WorkBody = {
  id: string;
  type: string;
  date: string;
  details?: Record<string, unknown>;
} & (
  | { scope: 'bed'; bedId: string; plantId?: string }
  | { scope: 'instance'; plantInstanceId: string }
  | { scope: 'crops'; bedId: string; plantInstanceIds: string[] }
);

type WorkTarget<T extends WorkBody = WorkBody> = T extends WorkBody
  ? Omit<T, 'id' | 'type' | 'date' | 'details'>
  : never;

const targetFromRow = (
  world: AgroWorld,
  { bed = '', crop, crops, plant }: Record<string, string>
): WorkTarget => {
  if (crops) {
    return {
      scope: 'crops',
      bedId: named(world, bed),
      plantInstanceIds: idsNamed(world, crops)
    };
  }
  if (crop) return { scope: 'instance', plantInstanceId: named(world, crop) };

  return {
    scope: 'bed',
    bedId: named(world, bed),
    ...(plant && { plantId: named(world, plant) })
  };
};

const detailsFromRow = (
  world: AgroWorld,
  { type, anomaly, from, to }: Record<string, string>
): Record<string, unknown> => ({
  ...CultivationLogEntryMother.detailsOf(
    requireOneOf(CULTIVATION_LOG_TYPES, type ?? '', 'type'),
    'minimum'
  ),
  ...(type === 'treatment' && { target: 'pest' }),
  ...(anomaly && { anomalySlug: anomaly }),
  ...(from && { fromBedId: named(world, from) }),
  ...(to && { toBedId: named(world, to) })
});

/**
 * One row of work: `type`, `date`, and the `bed`, the `crop` or the `crops` of a
 * `bed` it was done on.
 * `plant` names a species, `anomaly` the one it fights, `from` and `to` the
 * beds of a move.
 */
const workFromRow = (
  world: AgroWorld,
  row: Record<string, string>
): WorkBody => {
  const { name, type = '', date = '' } = row;
  const details = detailsFromRow(world, row);

  return {
    id: name ? idCalled(world, name) : random.uuid(),
    type,
    date,
    ...(Object.keys(details).length > 0 && { details }),
    ...targetFromRow(world, row)
  };
};

const bedOfWork = async (
  body: WorkBody,
  reported: ReportedWork
): Promise<string> => {
  if (body.scope !== 'instance') return body.bedId;

  const crop = await suite()
    .container.resolve<PlantInstanceRepository>('plantInstanceRepository')
    .findOwnedById(body.plantInstanceId, suite().ids.user);
  assert.exists(crop, `Crop ${body.plantInstanceId} is not stored`);

  return reported.bedIn(crop);
};

const logWithEventStaged = async (body: WorkBody): Promise<void> => {
  const recordedAt = suite().clock.now();
  const reported = ReportedWork.create(body, recordedAt);
  const entry = CultivationLogEntry.record({
    id: createCultivationLogEntryId(body.id),
    userId: createUserId(suite().ids.user),
    recordedBy: suite().usernames.user,
    bedId: createBedId(await bedOfWork(body, reported)),
    reported,
    recordedAt
  });

  await repository().create(entry);
  await new MongoOutboxRepository({ db: suite().client.db() }).stage(
    entry.pullDomainEvents()
  );
};

Given(
  'this work was logged with its event staged:',
  async function (this: AgroWorld, table: DataTable) {
    for (const row of table.hashes()) {
      await logWithEventStaged(workFromRow(this, row)); // NOSONAR: the events are staged in the order of the table
    }
  }
);

Given(
  'the cultivation log entry {string} was deleted',
  async function (this: AgroWorld, name: string) {
    const deleted = await repository().deleteOwned(
      named(this, name),
      suite().ids.user
    );

    assert.isTrue(deleted, `Entry ${name} was not stored`);
  }
);

When('I log this work:', function (this: AgroWorld, table: DataTable) {
  const [row, ...rest] = table.hashes();
  assert.exists(row, 'The work to log is missing');
  assert.isEmpty(rest, 'One request logs one piece of work');

  prepareRequest(this, {
    method: 'POST',
    route: LOG_PATH,
    role: 'user',
    body: JSON.stringify(workFromRow(this, row))
  });
});

When(
  'I log a watering of {int} unknown crops of the bed {string}',
  function (this: AgroWorld, count: number, bedName: string) {
    prepareRequest(this, {
      method: 'POST',
      route: LOG_PATH,
      role: 'user',
      body: JSON.stringify({
        id: random.uuid(),
        scope: 'crops',
        bedId: named(this, bedName),
        plantInstanceIds: Array.from({ length: count }, () => random.uuid()),
        type: 'watering',
        date: suite().clock.now().toISOString().slice(0, 10)
      })
    });
  }
);

const handMadeCursor = (
  { date, recordedAt, id }: CultivationLogPosition,
  direction: string
): string =>
  Buffer.from(
    JSON.stringify([date, recordedAt.toISOString(), id, direction])
  ).toString('base64url');

Given(
  'a cursor of direction {string} is made by hand at the entry {string}',
  async function (this: AgroWorld, direction: string, name: string) {
    const { position } = await storedEntry(named(this, name));

    this.namedIds.set('cursor', handMadeCursor(position, direction));
  }
);

type LogPageBody = {
  data: { id: string }[];
  pagination: { limit: number; nextCursor?: string };
};

const SORT_BY_ORDER = { newest: '', oldest: '&sort[date]=asc' } as const;

const ORDERS = ['newest', 'oldest'] as const;

const byPosition = (left: Document, right: Document): number =>
  String(left.date).localeCompare(String(right.date)) ||
  Number(left.recordedAt) - Number(right.recordedAt);

type LogWalk = { order: string; limit: number; filter?: string };

const followThePages = async (
  world: AgroWorld,
  { order, limit, filter = '' }: LogWalk
): Promise<void> => {
  const sort = SORT_BY_ORDER[requireOneOf(ORDERS, order, 'order')];
  const narrowed = filter && `&${idIn(world, filter)}`;
  const responses: NonNullable<AgroWorld['responses']> = [];
  let next: string | undefined;

  do {
    const cursor = next ? `&pagination[cursor]=${next}` : '';
    const response = await buildRequest({
      method: 'get',
      route: `${LOG_PATH}?pagination[limit]=${limit}${sort}${narrowed}${cursor}`,
      token: tokenFor(world, 'user')
    }).expect(200);
    responses.push(response);
    next = (response.body as LogPageBody).pagination.nextCursor;
  } while (next !== undefined);

  world.route = LOG_PATH;
  world.method = 'GET';
  world.responses = responses;
};

const assertPagesList = (
  world: AgroWorld,
  pageCount: number,
  expected: readonly string[]
): void => {
  const pages = world.responses ?? [];
  const listed = pages.flatMap(({ body }) =>
    (body as LogPageBody).data.map(({ id }) => id)
  );

  assert.lengthOf(pages, pageCount);
  assert.deepEqual(listed, expected);
};

When(
  'I list the cultivation log {word} day first in pages of {int} until there is no next page',
  async function (this: AgroWorld, order: string, limit: number) {
    await followThePages(this, { order, limit });
  }
);

When(
  'I list the cultivation log with {string} {word} day first in pages of {int} until there is no next page',
  async function (
    this: AgroWorld,
    filter: string,
    order: string,
    limit: number
  ) {
    await followThePages(this, { order, limit, filter });
  }
);

Then(
  'the {int} pages should list each seeded cultivation log entry exactly once, {word} day first',
  function (this: AgroWorld, pageCount: number, order: string) {
    // Seeded entries come by id, and a stable sort keeps that as the tie-break.
    const seeded = [...(seededEntries.get(this) ?? [])]
      .sort(byPosition)
      .map(({ _id }) => fromMongoId(_id));
    if (requireOneOf(ORDERS, order, 'order') === 'newest') seeded.reverse();

    assert.isNotEmpty(seeded, 'No cultivation log entry was seeded');
    assertPagesList(this, pageCount, seeded);
  }
);

Then(
  'the {int} pages should list exactly the cultivation log entries {string}',
  function (this: AgroWorld, pageCount: number, names: string) {
    assertPagesList(this, pageCount, idsNamed(this, names));
  }
);

Then(
  'the listed cultivation log entries should be {string}',
  async function (this: AgroWorld, names: string) {
    const { data } = (await currentResponse(this)).body as LogPageBody;

    assert.deepEqual(
      data.map(({ id }) => id),
      idsNamed(this, names)
    );
  }
);

Then(
  'the listed {string} of the cultivation log should be:',
  async function (this: AgroWorld, field: string, docString: string) {
    const { data } = (await currentResponse(this)).body as {
      data: Record<string, unknown>[];
    };

    assert.deepEqual(
      data.map((entry) => entry[field]),
      JSON.parse(interpolateJson(docString, this.placeholders()))
    );
  }
);

Then(
  'the only stored cultivation log entry should belong to {string} and name {string} as its author',
  async function (this: AgroWorld, owner: string, author: string) {
    const [only, ...rest] = await storedEntries();
    assert.exists(only, 'No cultivation log entry is stored');
    assert.isEmpty(rest);

    await assertStoredFor(this, fromMongoId(only._id), owner, author);
  }
);

Then(
  'the page of the log should hold exactly the pagination fields {string}',
  async function (this: AgroWorld, fields: string) {
    const { pagination } = (await currentResponse(this)).body as LogPageBody;

    assert.sameMembers(Object.keys(pagination), fields.split(','));
  }
);

Then(
  'the stored cultivation log entry {string} should be the one in the response',
  async function (this: AgroWorld, reference: string) {
    const {
      userId,
      originLocationId: _originLocationId,
      originLocationName: _originLocationName,
      version: _version,
      ...fields
    } = (await storedEntry(idIn(this, reference))).toPrimitives();

    assert.strictEqual(userId, suite().ids.user);
    assert.deepEqual((await currentResponse(this)).body, {
      ...fields,
      recordedAt: fields.recordedAt.toISOString()
    });
  }
);

Then(
  'no cultivation log entry should be stored with id {string}',
  async function (this: AgroWorld, reference: string) {
    const id = idIn(this, reference);
    const document = await rawCollection('cultivation_log_entries').findOne({
      _id: toMongoId(id)
    });

    assert.isNull(document, `Entry ${id} should not be stored`);
  }
);

Then(
  'only the entry {string} should be gone from the cultivation log',
  async function (this: AgroWorld, name: string) {
    const id = named(this, name);
    const seeded = seededEntries.get(this) ?? [];
    const kept = seeded.filter(({ _id }) => fromMongoId(_id) !== id);

    assert.lengthOf(kept, seeded.length - 1);
    assert.deepEqual(await storedEntries(), kept);
  }
);

Given(
  'the cultivation log holds entries about the bed {string} and about the crop {string}, alone and in a set with {string}',
  async function (
    this: AgroWorld,
    bedName: string,
    cropName: string,
    companionName: string
  ) {
    const bedId = named(this, bedName);
    const bed = await storedBed(bedId);
    const userId = fromMongoId(bed.userId);
    const locationId = bed.locationId ? fromMongoId(bed.locationId) : null;
    const plantInstanceId = named(this, cropName);
    const companionId = named(this, companionName);
    const { plantId } = this;
    assert.exists(plantId, 'No plant was seeded');
    const entries = [
      CultivationLogEntryMother.forBed({
        userId,
        bedId,
        bedName,
        locationId,
        cropsSnapshot: []
      }),
      CultivationLogEntryMother.withoutOptionalFields({ userId, bedId }),
      CultivationLogEntryMother.forCrop({
        userId,
        bedId,
        bedName,
        locationId,
        plantInstanceId,
        cropsSnapshot: [{ plantInstanceId, plantId }]
      }),
      CultivationLogEntryMother.forCrops({
        userId,
        bedId,
        bedName,
        locationId,
        plantInstanceIds: [plantInstanceId, companionId],
        cropsSnapshot: [
          { plantInstanceId, plantId },
          { plantInstanceId: companionId, plantId }
        ]
      }),
      CultivationLogEntryMother.of(
        { type: 'harvest', scope: 'bed' },
        { userId, bedId, bedName, locationId, plantId, cropsSnapshot: [] }
      )
    ];

    await store(this, entries);
  }
);

Then(
  'the entries of the cultivation log page should hold bedName {string} and cropsSnapshot for {string}',
  async function (this: AgroWorld, bedName: string, cropName: string) {
    const { data } = (await currentResponse(this)).body as {
      data: Array<{
        bedName?: string;
        cropsSnapshot?: Array<{ plantInstanceId: string; plantId: string }>;
      }>;
    };
    const plantInstanceId = named(this, cropName);

    const withBedName = data.filter((entry) => entry.bedName === bedName);
    assert.isAbove(
      withBedName.length,
      0,
      'No entry held the historical bedName'
    );

    const withCropSnapshot = data.filter((entry) =>
      entry.cropsSnapshot?.some(
        (crop) =>
          crop.plantInstanceId === plantInstanceId &&
          (this.plantId
            ? crop.plantId === this.plantId
            : typeof crop.plantId === 'string' && crop.plantId.length > 0)
      )
    );
    assert.isAbove(
      withCropSnapshot.length,
      0,
      'No entry held the crop snapshot with matching plantInstanceId and plantId'
    );
  }
);

Then(
  'the stored crop {string} should have been removed with its bed',
  async function (this: AgroWorld, cropName: string) {
    const crop = await rawCollection('plant_instances').findOne({
      _id: toMongoId(named(this, cropName))
    });
    assert.exists(crop, `Crop ${cropName} not found`);
    const bed = await storedBed(fromMongoId(crop.bedId));

    assert.strictEqual(crop.instanceStatus, 'removed');
    assert.strictEqual(crop.removedAt, bed.deletedAt);
  }
);

Then(
  'the stored cultivation log entry {string} should belong to {string} and name {string} as its author',
  async function (
    this: AgroWorld,
    reference: string,
    owner: string,
    author: string
  ) {
    await assertStoredFor(this, idIn(this, reference), owner, author);
  }
);

Then(
  'every seeded cultivation log entry should be as it was',
  async function (this: AgroWorld) {
    const seeded = seededEntries.get(this) ?? [];
    assert.isNotEmpty(seeded, 'No cultivation log entry was seeded');
    const seededIds = new Set(seeded.map(({ _id }) => fromMongoId(_id)));

    assert.deepEqual(
      (await storedEntries()).filter(({ _id }) =>
        seededIds.has(fromMongoId(_id))
      ),
      seeded
    );
  }
);

Then(
  'the cultivation log should be unchanged since it was seeded',
  async function (this: AgroWorld) {
    const seeded = seededEntries.get(this);
    assert.isNotEmpty(seeded, 'No cultivation log entry was seeded');

    assert.deepEqual(await storedEntries(), seeded);
  }
);
