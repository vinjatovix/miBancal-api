import { type DataTable, Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';
import request from 'supertest';

import { BED_ENVIRONMENTS } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import { BED_TYPES } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { CropGrowthStatus } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { requireOneOf } from '../../../../../src/shared/domain/utils/requireOneOf.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  LocationSharingSeeder,
  type SeededBed,
  type SeededCrop
} from '../shared/seeders/index.js';
import {
  currentResponse,
  gardenerNamed,
  idOf,
  interpolateJson,
  openSession,
  plainValue,
  rawCollection,
  suite,
  type AgroWorld,
  whenGiven
} from './utils/index.js';

type Row = Record<string, string>;
type PlainDocument = Record<string, unknown>;

const OWN_COLLECTIONS = [
  'beds',
  'plant_instances',
  'cultivation_log_entries',
  'reminders'
] as const;

const COLLECTION_OF: Readonly<Record<string, string>> = {
  bed: 'beds',
  crop: 'plant_instances'
};

const GROWTH_STATUSES = Object.values(CropGrowthStatus);

type HeldLayout = { readonly tag: string; readonly url: string };

const heldLayouts = new WeakMap<AgroWorld, Map<string, HeldLayout>>();

const heldLayoutsOf = (world: AgroWorld): Map<string, HeldLayout> => {
  const held = heldLayouts.get(world) ?? new Map<string, HeldLayout>();
  heldLayouts.set(world, held);

  return held;
};

const getLayoutAs = async (
  world: AgroWorld,
  { url, gardener, tag = '' }: { url: string; gardener: string; tag?: string }
): Promise<request.Response> =>
  request(suite().httpServer)
    .get(url)
    .set(
      'Authorization',
      `Bearer ${await openSession(suite().container, gardenerNamed(world, gardener))}`
    )
    .set('If-None-Match', tag);

const seeder = () => LocationSharingSeeder(suite().container);

const namesIn = (list: string): string[] =>
  list
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');

const pointIn = ({ x, y }: Row): { position?: { x: number; y: number } } =>
  x && y ? { position: { x: Number(x), y: Number(y) } } : {};

const bedIn = (row: Row): SeededBed => ({
  ...pointIn(row),
  ...whenGiven(row.type, (type) => ({
    bedType: requireOneOf(BED_TYPES, type, 'type')
  })),
  ...whenGiven(row.environment, (environment) => ({
    environment: requireOneOf(BED_ENVIRONMENTS, environment, 'environment')
  })),
  ...whenGiven(row.width, (width) => ({ width: Number(width) })),
  ...whenGiven(row.height, (height) => ({ height: Number(height) })),
  ...whenGiven(row.rotation, (rotation) => ({ rotation: Number(rotation) }))
});

/** Seeds that share a hole name it with the same word. */
const holeCalled = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name) ?? random.uuid();
  world.namedIds.set(name, id);

  return id;
};

const cropIn = (world: AgroWorld, row: Row): SeededCrop => ({
  ...pointIn(row),
  ...whenGiven(row.status, (status) => ({
    growthStatus: requireOneOf(GROWTH_STATUSES, status, 'status')
  })),
  ...whenGiven(row.sownAt, (sownAt) => ({ sownAt })),
  ...whenGiven(row.germinatedAt, (germinatedAt) => ({ germinatedAt })),
  ...whenGiven(row.variety, (variety) => ({ variety })),
  ...whenGiven(row.notes, (notes) => ({ notes })),
  ...whenGiven(row.lot, (lot) => ({ seedLotId: idOf(world, lot) })),
  ...whenGiven(row.hole, (hole) => ({ holeId: holeCalled(world, hole) })),
  ...whenGiven(row.boughtOn, (boughtOn) => ({ boughtOn })),
  ...whenGiven(row.nursery, (nursery) => ({ nursery })),
  ...whenGiven(row.arrivedOn, (arrivedOn) => ({ arrivedOn })),
  ...whenGiven(row.version, (version) => ({ version: Number(version) })),
  ...(row.sownHere === 'yes' && { sownHere: true }),
  isSowingEstimated: row.estimated === 'yes'
});

const currentPlantId = (world: AgroWorld): string => {
  assert.exists(world.plantId, 'Seed a family and a plant first');

  return world.plantId;
};

const plainDocuments = async (
  collection: string,
  filter: Record<string, unknown>
): Promise<PlainDocument[]> =>
  (await rawCollection(collection).find(filter).toArray()).map(
    (document) => plainValue(document) as PlainDocument
  );

const ownedBy = (
  world: AgroWorld,
  name: string
): { userId: ReturnType<typeof toMongoId> } => ({
  userId: toMongoId(gardenerNamed(world, name).id)
});

const handoverEntriesOf = (
  world: AgroWorld,
  owner: string
): Promise<PlainDocument[]> =>
  plainDocuments('cultivation_log_entries', {
    ...ownedBy(world, owner),
    type: 'handover'
  });

const bodyOf = async <T>(world: AgroWorld): Promise<T> =>
  (await currentResponse(world)).body as T;

Given(
  'the location {string} has these beds:',
  async function (this: AgroWorld, location: string, table: DataTable) {
    for (const row of table.hashes()) {
      const name = row.name ?? '';
      this.namedIds.set(
        name,
        await seeder().bedWith(
          { locationId: idOf(this, location) },
          name,
          bedIn(row)
        )
      );
    }
  }
);

Given(
  'the gardener {string} has a {word} bed named {string} without a location',
  async function (this: AgroWorld, owner: string, type: string, name: string) {
    this.namedIds.set(
      name,
      await seeder().bedWith(
        { owner: gardenerNamed(this, owner) },
        name,
        bedIn({ type })
      )
    );
  }
);

Given(
  'the gardener {string} has these seed lots of the plant:',
  async function (this: AgroWorld, owner: string, table: DataTable) {
    for (const { name = '', variety, deleted } of table.hashes()) {
      this.namedIds.set(
        name,
        await seeder().seedLotWith(
          gardenerNamed(this, owner),
          currentPlantId(this),
          {
            ...whenGiven(variety, (given) => ({ variety: given })),
            isDeleted: deleted === 'yes'
          }
        )
      );
    }
  }
);

Given(
  'the bed {string} has these crops of the plant:',
  async function (this: AgroWorld, bed: string, table: DataTable) {
    for (const row of table.hashes()) {
      this.namedIds.set(
        row.name ?? '',
        await seeder().cropWith(
          idOf(this, bed),
          currentPlantId(this),
          cropIn(this, row)
        )
      );
    }
  }
);

/** The new crops are called as the old ones, after the name of the new bed. */
Given(
  'the gardener {string} handed over the bed {string} to the location {string} as {string} on {string}',
  async function (
    this: AgroWorld,
    giver: string,
    bed: string,
    location: string,
    name: string,
    on: string
  ) {
    const known = [...this.namedIds];
    const { bedId, crops } = await seeder().handedOverBed(
      idOf(this, bed),
      idOf(this, location),
      { giver: gardenerNamed(this, giver), on, at: suite().clock.now() }
    );

    this.namedIds.set(name, bedId);
    for (const [oldId, newId] of crops) {
      const [cropName] = known.find(([, id]) => id === oldId) ?? [oldId];
      this.namedIds.set(`${name} ${cropName}`, newId);
    }
  }
);

Given(
  'the gardener {string} handed over the crop {string} to the bed {string} as {string} on {string}',
  async function (
    this: AgroWorld,
    giver: string,
    crop: string,
    bed: string,
    name: string,
    on: string
  ) {
    this.namedIds.set(
      name,
      await seeder().handedOverCrop(idOf(this, crop), idOf(this, bed), {
        giver: gardenerNamed(this, giver),
        on,
        at: suite().clock.now()
      })
    );
  }
);

Given(
  'the {word} entry of {string} about {string} is called {string}',
  async function (
    this: AgroWorld,
    direction: string,
    owner: string,
    thing: string,
    name: string
  ) {
    const id = idOf(this, thing);
    const [entry, ...others] = (await handoverEntriesOf(this, owner)).filter(
      ({ details, scope, bedId, plantInstanceId }) =>
        (details as { direction: string }).direction === direction &&
        (scope === 'bed' ? bedId : plantInstanceId) === id
    );
    assert.exists(entry, `${owner} has no ${direction} entry about ${thing}`);
    assert.isEmpty(others, `${owner} has several entries about ${thing}`);

    this.namedIds.set(name, String(entry._id));
  }
);

Then(
  'the crops of the response are called {string}',
  async function (this: AgroWorld, names: string) {
    const crops = await bodyOf<{ id: string }[]>(this);
    const given = namesIn(names);
    assert.lengthOf(crops, given.length);

    given.forEach((name, index) => {
      this.namedIds.set(name, crops[index]?.id ?? '');
    });
  }
);

Then(
  'the bed of the response is called {string} and its crops {string}',
  async function (this: AgroWorld, bed: string, names: string) {
    const { id, plantInstances } = await bodyOf<{
      id: string;
      plantInstances: string[];
    }>(this);
    const given = namesIn(names);
    assert.lengthOf(plantInstances, given.length);

    this.namedIds.set(bed, id);
    given.forEach((name, index) => {
      this.namedIds.set(name, plantInstances[index] ?? '');
    });
  }
);

const arrivalIn = (row: Row): PlainDocument => ({
  ...whenGiven(row.arrivedAt, (arrivedAt) => ({
    arrival: {
      arrivedAt,
      ...(row.estimated === 'yes' && { sownAtEstimated: true })
    }
  }))
});

Then(
  'the arrivals of the listed crops should be:',
  async function (this: AgroWorld, table: DataTable) {
    const { data } = await bodyOf<{
      data: { id: string; arrival?: PlainDocument }[];
    }>(this);

    assert.sameDeepMembers(
      data.map(({ id, arrival }) => ({ id, ...(arrival && { arrival }) })),
      table.hashes().map((row) => ({
        id: idOf(this, row.crop ?? ''),
        ...arrivalIn(row)
      }))
    );
  }
);

Then(
  'the canvas should show these crops in their beds since:',
  async function (this: AgroWorld, table: DataTable) {
    const { placedBeds } = await bodyOf<{
      placedBeds: {
        id: string;
        crops: { id: string; enteredAt: string }[];
      }[];
    }>(this);

    assert.sameDeepMembers(
      placedBeds.flatMap(({ id: bed, crops }) =>
        crops.map(({ id, enteredAt }) => ({ bed, id, enteredAt }))
      ),
      table.hashes().map(({ crop = '', bed = '', enteredAt }) => ({
        bed: idOf(this, bed),
        id: idOf(this, crop),
        enteredAt: enteredAt ?? ''
      }))
    );
  }
);

Then(
  /^the crops of the entry should be (?:none|"(.*)")$/,
  async function (this: AgroWorld, names: string | undefined) {
    const { cropsSnapshot } = await bodyOf<{
      cropsSnapshot?: { plantInstanceId: string }[];
    }>(this);

    assert.sameMembers(
      (cropsSnapshot ?? []).map(({ plantInstanceId }) => plantInstanceId),
      namesIn(names ?? '').map((name) => idOf(this, name))
    );
  }
);

Then(
  'the stored arrival of the crop {string} should be on {string} with a recorded sowing day',
  async function (this: AgroWorld, crop: string, arrivedAt: string) {
    const [stored] = await plainDocuments('plant_instances', {
      _id: toMongoId(idOf(this, crop))
    });

    assert.deepEqual(stored?.arrival, { arrivedAt });
  }
);

Then(
  'the crops of the bed with id {string} should be {int} of {string}, sown on {string}, without an arrival',
  async function (
    this: AgroWorld,
    bedId: string,
    count: number,
    owner: string,
    sownAt: string
  ) {
    const crops = await plainDocuments('plant_instances', {
      bedId: toMongoId(bedId)
    });
    assert.lengthOf(crops, count);

    for (const crop of crops) {
      assert.include(crop, { userId: gardenerNamed(this, owner).id, sownAt });
      assert.notProperty(crop, 'arrival');
    }
  }
);

Then(
  'the response body should hold the id of none of {string}',
  async function (this: AgroWorld, names: string) {
    const body = JSON.stringify(await bodyOf(this));

    for (const name of namesIn(names)) {
      assert.notInclude(body, idOf(this, name));
    }
  }
);

/** Every stored field except the id and the audit data. */
Then(
  'the stored {word} {string} should be exactly:',
  async function (
    this: AgroWorld,
    kind: string,
    name: string,
    docString: string
  ) {
    const collection = COLLECTION_OF[kind];
    assert.exists(collection, `Unknown kind of record: ${kind}`);
    const [stored] = await plainDocuments(collection, {
      _id: toMongoId(idOf(this, name))
    });
    assert.exists(stored, `The ${kind} ${name} is not stored`);
    const { _id, metadata: _metadata, ...fields } = stored;

    assert.deepEqual(
      fields,
      JSON.parse(
        interpolateJson(docString, this.placeholders())
      ) as PlainDocument
    );
  }
);

Then(
  'the stored {word} {string} should have been created by {string}',
  async function (this: AgroWorld, kind: string, name: string, author: string) {
    const [stored] = await plainDocuments(COLLECTION_OF[kind] ?? kind, {
      _id: toMongoId(idOf(this, name))
    });

    assert.include(stored?.metadata as object, {
      createdBy: gardenerNamed(this, author).username,
      updatedBy: gardenerNamed(this, author).username
    });
  }
);

/**
 * All the handover entries of the log, whole: a field with no column or an
 * empty cell is one that the entry must not hold.
 */
Then(
  'the handover entries of {string} should be exactly:',
  async function (this: AgroWorld, owner: string, table: DataTable) {
    const stored = await handoverEntriesOf(this, owner);
    const expected = table.hashes().map((row) => ({
      userId: gardenerNamed(this, owner).id,
      scope: row.crop ? 'instance' : 'bed',
      bedId: idOf(this, row.bed ?? ''),
      bedName: row.bedName || row.bed,
      ...whenGiven(row.location, (location) => ({
        locationId: idOf(this, location),
        locationName: location
      })),
      ...whenGiven(row.crop, (crop) => ({ plantInstanceId: idOf(this, crop) })),
      type: 'handover',
      date: row.date,
      details: { direction: row.direction },
      cropsSnapshot: namesIn(row.crop || (row.crops ?? '')).map((crop) => ({
        plantInstanceId: idOf(this, crop),
        plantId: currentPlantId(this)
      })),
      recordedBy: gardenerNamed(this, row.author ?? '').username
    }));

    assert.sameDeepMembers(
      stored.map(({ _id, recordedAt: _recordedAt, ...entry }) => entry),
      expected
    );
  }
);

const recordsOf = async (world: AgroWorld, owner: string): Promise<string> => {
  const records = await Promise.all(
    OWN_COLLECTIONS.map((collection) =>
      plainDocuments(collection, ownedBy(world, owner))
    )
  );

  return JSON.stringify(records);
};

Then(
  'the stored records of {string} should identify none of {string}',
  async function (this: AgroWorld, owner: string, names: string) {
    const records = await recordsOf(this, owner);

    for (const name of namesIn(names)) {
      assert.notInclude(records, idOf(this, name));
      assert.notInclude(records, `"${name}"`);
    }
  }
);

/** For a container, which keeps its name in the garden where it arrives. */
Then(
  'the stored records of {string} should hold the id of none of {string}',
  async function (this: AgroWorld, owner: string, names: string) {
    const records = await recordsOf(this, owner);

    for (const name of namesIn(names)) {
      assert.notInclude(records, idOf(this, name));
    }
  }
);

Given(
  'the gardener {string} holds the layout tag of the location {string}',
  async function (this: AgroWorld, gardener: string, location: string) {
    const url = `/api/v1/locations/${idOf(this, location)}/layout`;
    const { status, headers } = await getLayoutAs(this, { url, gardener });
    assert.strictEqual(status, 200);

    heldLayoutsOf(this).set(gardener, { tag: String(headers.etag), url });
  }
);

Then(
  'the layout tag that {string} held should be outdated',
  async function (this: AgroWorld, gardener: string) {
    const held = heldLayoutsOf(this).get(gardener);
    assert.exists(held, `${gardener} held no layout tag`);
    const { status, headers } = await getLayoutAs(this, { ...held, gardener });

    assert.strictEqual(status, 200);
    assert.notStrictEqual(headers.etag, held.tag);
  }
);

const holesOf = async (
  world: AgroWorld,
  names: string
): Promise<(string | undefined)[]> => {
  const crops = await plainDocuments('plant_instances', {
    _id: { $in: namesIn(names).map((name) => toMongoId(idOf(world, name))) }
  });
  assert.lengthOf(crops, namesIn(names).length);

  return crops.map(({ holeId }) => holeId as string | undefined);
};

Then(
  'the crops {string} should be stored in the hole {string}',
  async function (this: AgroWorld, names: string, hole: string) {
    assert.deepEqual(
      [...new Set(await holesOf(this, names))],
      [idOf(this, hole)]
    );
  }
);

Then(
  'the crops {string} should be stored in no hole',
  async function (this: AgroWorld, names: string) {
    assert.deepEqual([...new Set(await holesOf(this, names))], [undefined]);
  }
);
