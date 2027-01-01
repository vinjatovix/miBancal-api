import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';
import type { Document } from 'mongodb';
import request from 'supertest';

import type { MongoCultivationLogEntryDocument } from '../../../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/types/MongoCultivationLogEntryDocument.js';
import { cultivationLogEntryPersistenceMapper } from '../../../../../src/Contexts/Agro/CultivationLogs/mappers/cultivationLogEntryPersistenceMapper.js';
import type { CropStartLog } from '../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/CropStartLog.js';
import { cropStartChangesOf } from '../../../../../src/Contexts/Agro/PlantInstances/application/services/cropStartChangesOf.js';
import type { PlantInstance } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import type { CropStart } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceRepository } from '../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { UnitOfWork } from '../../../../../src/Contexts/shared/application/interfaces/index.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import type { Nullable } from '../../../../../src/shared/domain/types/Nullable.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  LocationSharingSeeder,
  type SeededCrop
} from '../shared/seeders/index.js';
import {
  cropIdsOf,
  currentResponse,
  gardenerNamed,
  idBehind,
  idOf,
  interpolateJson,
  openSession,
  prepareRequest,
  rawCollection,
  registerCropGroup,
  suite,
  whenGiven,
  type AgroWorld
} from './utils/index.js';

type Row = Record<string, string>;

const BATCH_ROUTE = '/api/v1/plant-instances/batch';
const COLUMNS = 10;
const STEP_CM = 10;
const SEEDLING_SOWN_AT = '2026-03-25';

/** `count` makes a group: its crops are called as the group plus a number. */
const nameCrops = (
  world: AgroWorld,
  { name = '', count }: Row
): { name: string; id: string }[] => {
  const names = count
    ? Array.from({ length: Number(count) }, (_, index) => `${name}${index + 1}`)
    : [name];
  if (count) registerCropGroup(world, name, names);

  return names.map((cropName) => {
    const id = random.uuid();
    world.namedIds.set(cropName, id);

    return { name: cropName, id };
  });
};

const spotNumber = (index: number, firstY = 0): { x: number; y: number } => ({
  x: 5 + (index % COLUMNS) * STEP_CM,
  y: 5 + firstY + Math.floor(index / COLUMNS) * STEP_CM
});

const plantOf = (world: AgroWorld, { plant }: Row): string => {
  const id = plant ? idOf(world, plant) : world.plantId;
  assert.exists(id, 'Seed a family and a plant first');

  return id;
};

const storedVersions = async (
  ids: readonly string[]
): Promise<Map<string, number>> => {
  const stored = await rawCollection('plant_instances')
    .find({ _id: { $in: ids.map((id) => toMongoId(id)) } })
    .toArray();

  return new Map(
    stored.map(({ _id, version }) => [fromMongoId(_id), version as number])
  );
};

const batchItemsOf = async (
  world: AgroWorld,
  rows: readonly Row[],
  fieldsOf: (row: Row) => Record<string, unknown>
): Promise<Record<string, unknown>[]> => {
  const crops = rows.flatMap((row) =>
    cropIdsOf(world, row.crops ?? '').map((id) => ({ id, row }))
  );
  const versions = await storedVersions(crops.map(({ id }) => id));

  return crops.map(({ id, row }) => ({
    id,
    version: versions.get(id) ?? 0,
    ...fieldsOf(row)
  }));
};

const activeCrops = (ids: readonly string[]): Promise<PlantInstance[]> =>
  suite()
    .container.resolve<PlantInstanceRepository>('plantInstanceRepository')
    .findActiveOfAnyOwnerByIds(ids);

const followStartsOf = async (
  world: AgroWorld,
  ids: readonly string[],
  author: string,
  startsBefore: ReadonlyMap<string, CropStart | undefined> = new Map()
): Promise<void> => {
  const { container, clock } = suite();
  const crops = await activeCrops(ids);
  const [{ userId: ownerId } = assert.fail('No crop was seeded')] = crops;
  const at = clock.now();

  await container.resolve<UnitOfWork>('unitOfWork').run(() =>
    container.resolve<CropStartLog>('cropStartLog').follow({
      ownerId,
      actor: gardenerNamed(world, author).username,
      at,
      crops: cropStartChangesOf(
        crops.map((crop) => ({
          crop,
          startBefore: startsBefore.get(crop.id)
        })),
        at
      )
    })
  );
};

const storedStartOf = async (
  world: AgroWorld,
  type: CropStart['type'],
  crop: string
): Promise<MongoCultivationLogEntryDocument> => {
  const document = await rawCollection(
    'cultivation_log_entries'
  ).findOne<MongoCultivationLogEntryDocument>({
    type,
    plantInstanceIds: toMongoId(idOf(world, crop))
  });
  assert.exists(document, `The crop ${crop} is in no ${type}`);

  return document;
};

const TAGGED_ROUTES: Readonly<Record<string, string>> = {
  bed: '/api/v1/beds',
  crop: '/api/v1/plant-instances',
  entry: '/api/v1/cultivation-log-entries'
};

const heldTags = new WeakMap<AgroWorld, Map<string, string>>();

const currentTag = async (
  world: AgroWorld,
  gardener: string,
  { kind, name }: { kind: string; name: string }
): Promise<string> => {
  const { httpServer, container } = suite();
  const { headers } = await request(httpServer)
    .get(`${TAGGED_ROUTES[kind]}/${idOf(world, name)}`)
    .set(
      'Authorization',
      `Bearer ${await openSession(container, gardenerNamed(world, gardener))}`
    )
    .expect(200);
  assert.isString(headers.etag, `The ${kind} ${name} has no tag`);

  return headers.etag as string;
};

Given(
  'the gardener {string} holds the tag of the {word} {string}',
  async function (
    this: AgroWorld,
    gardener: string,
    kind: string,
    name: string
  ) {
    const held = heldTags.get(this) ?? new Map<string, string>();
    held.set(
      `${kind} ${name}`,
      await currentTag(this, gardener, { kind, name })
    );
    heldTags.set(this, held);
  }
);

Then(
  /^the tag of the (bed|crop|entry) "([^"]+)" (should|should not) be the one that "([^"]+)" held$/,
  async function (
    this: AgroWorld,
    kind: string,
    name: string,
    polarity: string,
    gardener: string
  ) {
    const held = heldTags.get(this)?.get(`${kind} ${name}`);
    assert.exists(held, `${gardener} held no tag of the ${kind} ${name}`);

    assert.strictEqual(
      (await currentTag(this, gardener, { kind, name })) === held,
      polarity === 'should'
    );
  }
);

Given(
  'the bed {string} was discarded',
  async function (this: AgroWorld, name: string) {
    await rawCollection('beds').updateOne(
      { _id: toMongoId(idOf(this, name)) },
      { $set: { deleted: true, deletedAt: suite().clock.now().toISOString() } }
    );
  }
);

const seedCropRows = async (
  world: AgroWorld,
  table: DataTable,
  fieldsOf: (row: Row) => SeededCrop
): Promise<string[]> => {
  const ids: string[] = [];
  for (const row of table.hashes()) {
    const names = nameCrops(world, row);
    for (const [index, { name }] of names.entries()) {
      const id = await LocationSharingSeeder(suite().container).cropWith(
        idOf(world, row.bed ?? ''),
        plantOf(world, row),
        { position: spotNumber(index), ...fieldsOf(row) }
      );
      world.namedIds.set(name, id);
      ids.push(id);
    }
  }

  return ids;
};

Given(
  'the gardener {string} confirmed these sowings:',
  async function (this: AgroWorld, author: string, table: DataTable) {
    const ids = await seedCropRows(this, table, (row) => ({
      sownHere: true,
      ...whenGiven(row.sownAt, (sownAt) => ({ sownAt }))
    }));

    await followStartsOf(this, ids, author);
  }
);

/** A day that has not started leaves no entry, as in the application. */
Given(
  'the gardener {string} planted these bought seedlings:',
  async function (this: AgroWorld, author: string, table: DataTable) {
    const ids = await seedCropRows(this, table, ({ plantedAt, nursery }) => {
      assert.exists(plantedAt, 'A bought seedling needs its planting day');

      return {
        sownAt: SEEDLING_SOWN_AT,
        boughtOn: plantedAt,
        ...whenGiven(nursery, (name) => ({ nursery: name }))
      };
    });

    await followStartsOf(this, ids, author);
  }
);

Given(
  'the gardener {string} had bought the crop {string} and planted it on {string}',
  async function (
    this: AgroWorld,
    author: string,
    crop: string,
    plantedAt: string
  ) {
    const id = idOf(this, crop);
    await rawCollection('plant_instances').updateOne(
      { _id: toMongoId(id) },
      { $set: { boughtSeedling: { plantedAt } } }
    );

    await followStartsOf(this, [id], author);
  }
);

Given(
  'the gardener {string} later named {string} as the nursery of the crops {string}',
  async function (
    this: AgroWorld,
    author: string,
    nursery: string,
    crops: string
  ) {
    const ids = cropIdsOf(this, crops);
    const startsBefore = new Map(
      (await activeCrops(ids)).map(({ id, start }) => [id as string, start])
    );
    await rawCollection('plant_instances').updateMany(
      { _id: { $in: ids.map((id) => toMongoId(id)) } },
      { $set: { 'boughtSeedling.nursery': nursery } }
    );

    await followStartsOf(this, ids, author, startsBefore);
  }
);

Given(
  'the planting of the crop {string} was deleted from the log',
  async function (this: AgroWorld, crop: string) {
    const { _id } = await storedStartOf(this, 'seedlingPlanting', crop);

    await rawCollection('cultivation_log_entries').deleteOne({ _id });
  }
);

Given(
  'the planting of the crop {string} is called {string}',
  async function (this: AgroWorld, crop: string, name: string) {
    const { _id } = await storedStartOf(this, 'seedlingPlanting', crop);

    this.namedIds.set(name, fromMongoId(_id));
  }
);

Given(
  'the gardener {string} confirmed the sowings of the crops {string}',
  async function (this: AgroWorld, author: string, crops: string) {
    const ids = cropIdsOf(this, crops);
    await rawCollection('plant_instances').updateMany(
      { _id: { $in: ids.map((id) => toMongoId(id)) } },
      { $set: { sownHere: true } }
    );

    await followStartsOf(this, ids, author);
  }
);

Given(
  'the sowing of the crop {string} was deleted from the log',
  async function (this: AgroWorld, crop: string) {
    const entry = await storedStartOf(this, 'sowing', crop);

    await rawCollection('cultivation_log_entries').deleteOne({
      _id: entry._id
    });
    await rawCollection('plant_instances').updateMany(
      { _id: { $in: entry.plantInstanceIds ?? [] } },
      { $unset: { sownHere: '' } }
    );
  }
);

Given(
  'the sowing of the crop {string} is called {string}',
  async function (this: AgroWorld, crop: string, name: string) {
    const document = await storedStartOf(this, 'sowing', crop);

    this.namedIds.set(name, fromMongoId(document._id));
  }
);

Given(
  'the thinning of the crop {string} is called {string}',
  async function (this: AgroWorld, crop: string, name: string) {
    const document = await rawCollection('cultivation_log_entries').findOne({
      type: 'thinning',
      plantInstanceIds: toMongoId(idOf(this, crop))
    });
    assert.exists(document, `The crop ${crop} is in no thinning`);

    this.namedIds.set(name, fromMongoId(document._id));
  }
);

Given(
  'the pricking out of the crop {string} is called {string}',
  async function (this: AgroWorld, crop: string, name: string) {
    const document = await rawCollection('cultivation_log_entries').findOne({
      type: 'prickingOut',
      plantInstanceIds: toMongoId(idOf(this, crop))
    });
    assert.exists(document, `The crop ${crop} is in no pricking out`);

    this.namedIds.set(name, fromMongoId(document._id));
  }
);

Then(
  'the crop of the response is called {string}',
  async function (this: AgroWorld, name: string) {
    const response = await currentResponse(this);
    const body = response.body as { id: string };

    this.namedIds.set(name, body.id);
  }
);

When(
  'the signed-in gardener places in the bed {string}:',
  function (this: AgroWorld, bed: string, table: DataTable) {
    const items = table.hashes().flatMap((row, rowIndex) =>
      nameCrops(this, row).map(({ id }, index) => ({
        id,
        plantId: plantOf(this, row),
        sownAt: row.sownAt,
        position: spotNumber(index, Number(row.y ?? rowIndex * 20)),
        ...whenGiven(row.sownHere, (sownHere) => ({
          sownHere: sownHere === 'yes'
        })),
        ...whenGiven(row.boughtOn, (plantedAt) => ({
          boughtSeedling: {
            plantedAt,
            ...whenGiven(row.nursery, (nursery) => ({ nursery }))
          }
        }))
      }))
    );

    prepareRequest(this, {
      method: 'POST',
      route: BATCH_ROUTE,
      role: 'loggedIn',
      body: JSON.stringify({ bedId: idOf(this, bed), items })
    });
  }
);

When(
  'the signed-in gardener changes in one batch:',
  async function (this: AgroWorld, table: DataTable) {
    const items = await batchItemsOf(
      this,
      table.hashes(),
      ({ changes = '{}' }) =>
        JSON.parse(interpolateJson(changes, this.placeholders())) as Record<
          string,
          unknown
        >
    );

    prepareRequest(this, {
      method: 'PATCH',
      route: BATCH_ROUTE,
      role: 'loggedIn',
      body: JSON.stringify({ items })
    });
  }
);

When(
  'the signed-in gardener removes in one batch:',
  async function (this: AgroWorld, table: DataTable) {
    const items = await batchItemsOf(
      this,
      table.hashes(),
      ({ reason, endedAt }) => ({
        reason,
        ...whenGiven(endedAt, (day) => ({ endedAt: day }))
      })
    );

    prepareRequest(this, {
      method: 'DELETE',
      route: BATCH_ROUTE,
      role: 'loggedIn',
      body: JSON.stringify({ items })
    });
  }
);

const entriesOf = async (
  world: AgroWorld,
  type: string,
  owner: string
): Promise<Document[]> =>
  rawCollection('cultivation_log_entries')
    .find({ type, userId: toMongoId(gardenerNamed(world, owner).id) })
    .toArray();

type EntrySummary = {
  scope?: string;
  bed: string;
  bedName: Nullable<string> | undefined;
  date: string;
  author: Nullable<string> | undefined;
  crops: string[];
  nursery: string | undefined;
};

const summaryOf = (document: Document, withScope = false): EntrySummary => {
  const entry = cultivationLogEntryPersistenceMapper.fromMongoDocument(
    document as unknown as MongoCultivationLogEntryDocument
  );

  return {
    ...(withScope && { scope: entry.scope }),
    bed: entry.bedId,
    bedName: entry.bedName,
    date: entry.date.toString(),
    author: entry.recordedBy,
    nursery: entry.nursery,
    crops: (entry.namedCropIds ?? []).toSorted((one, other) =>
      one.localeCompare(other)
    )
  };
};

/**
 * Exact: no other entry of the type is in the log of that gardener. The column
 * `scope` is optional. Without a `nursery`, the entry must hold none.
 */
Then(
  'the log of {string} should hold these {word} entries:',
  async function (
    this: AgroWorld,
    owner: string,
    type: string,
    table: DataTable
  ) {
    const withScope = table.raw()[0]?.includes('scope') ?? false;
    const expected = table
      .hashes()
      .map(
        ({
          scope,
          bed = '',
          date = '',
          author = owner,
          nursery,
          crops = ''
        }) => ({
          ...(withScope && { scope }),
          bed: idBehind(this, bed),
          bedName: bed,
          date,
          author: gardenerNamed(this, author).username,
          nursery: nursery || undefined,
          crops: cropIdsOf(this, crops).toSorted((one, other) =>
            one.localeCompare(other)
          )
        })
      );

    assert.sameDeepMembers(
      (await entriesOf(this, type, owner)).map((entry) =>
        summaryOf(entry, withScope)
      ),
      expected
    );
  }
);

Then(
  'the log of {string} should hold no {word} entry',
  async function (this: AgroWorld, owner: string, type: string) {
    assert.isEmpty(await entriesOf(this, type, owner));
  }
);

const storedCrops = (ids: readonly string[]): Promise<Document[]> =>
  rawCollection('plant_instances')
    .find({ _id: { $in: ids.map((id) => toMongoId(id)) } })
    .toArray();

Then(
  /^the crops "([^"]+)" (should|should not) be stored as sown in the garden$/,
  async function (this: AgroWorld, crops: string, polarity: string) {
    const ids = cropIdsOf(this, crops);
    const stored = await storedCrops(ids);

    assert.lengthOf(stored, ids.length);
    for (const crop of stored) {
      if (polarity === 'should') assert.propertyVal(crop, 'sownHere', true);
      else assert.notProperty(crop, 'sownHere');
    }
  }
);

Then(
  'no crop of the bed with id {string} should be stored as sown in the garden',
  async function (bedId: string) {
    assert.isNull(
      await rawCollection('plant_instances').findOne({
        bedId: toMongoId(bedId),
        sownHere: { $exists: true }
      })
    );
  }
);

Then(
  'none of the crops {string} should be stored',
  async function (this: AgroWorld, crops: string) {
    assert.isEmpty(await storedCrops(cropIdsOf(this, crops)));
  }
);

Then(
  'each bed copied from {string} should have one sowing on {string} with its {int} confirmed crop(s)',
  async function (
    this: AgroWorld,
    original: string,
    date: string,
    count: number
  ) {
    const originalId = toMongoId(idOf(this, original));
    const sowings = (
      await rawCollection('cultivation_log_entries')
        .find({ type: 'sowing', bedId: { $ne: originalId } })
        .toArray()
    ).map((entry) => summaryOf(entry));
    const copies = await rawCollection('beds')
      .find({ _id: { $ne: originalId } })
      .toArray();
    const confirmed = await rawCollection('plant_instances')
      .find({ sownHere: true, bedId: { $ne: originalId } })
      .toArray();

    assert.isNotEmpty(copies);
    assert.lengthOf(confirmed, count * copies.length);
    assert.sameDeepMembers(
      sowings.map(({ bed, crops, date: day }) => ({ bed, crops, date: day })),
      copies.map(({ _id }) => {
        const bed = fromMongoId(_id);

        return {
          bed,
          date,
          crops: confirmed
            .filter((crop) => fromMongoId(crop.bedId as typeof _id) === bed)
            .map((crop) => fromMongoId(crop._id))
            .toSorted((one, other) => one.localeCompare(other))
        };
      })
    );
  }
);

Then(
  /^the crops "([^"]+)" should be stored as bought on "([^"]+)"(?: from "([^"]+)")? at version (\d+)$/,
  async function (
    this: AgroWorld,
    crops: string,
    plantedAt: string,
    nursery: string | null,
    version: string
  ) {
    const ids = cropIdsOf(this, crops);
    const stored = await storedCrops(ids);

    assert.lengthOf(stored, ids.length);
    for (const crop of stored) {
      assert.deepEqual(crop.boughtSeedling, {
        plantedAt,
        ...(nursery && { nursery })
      });
      assert.strictEqual(crop.version, Number(version));
    }
  }
);

Then(
  'the crops {string} should not be stored as bought',
  async function (this: AgroWorld, crops: string) {
    const ids = cropIdsOf(this, crops);
    const stored = await storedCrops(ids);

    assert.lengthOf(stored, ids.length);
    for (const crop of stored) assert.notProperty(crop, 'boughtSeedling');
  }
);
