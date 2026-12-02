import { type DataTable, Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';

import {
  REMEDY_PURPOSES,
  type RemedyPurpose
} from '../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/RemedyPurpose.js';
import { PlantStatus } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/index.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  currentResponse,
  rawCollection,
  seedCropInCurrentBed,
  softDeleteDocument,
  storedBed,
  suite,
  updateStoredDocument,
  type AgroWorld
} from './utils/index.js';

type CropItemBody = {
  plantInstanceId: string;
  bedId: string;
  plantId: string;
  plantSlug: string;
  warnings: string[];
};

type RemedyBody = { slug: string; name: string; purposes: string[] };

type EntryBody = {
  slug: string;
  affectedCrops: CropItemBody[];
  remedies: RemedyBody[];
  attention: string;
};

type OutlookBody = {
  emergenceWindows?: EntryBody[];
  favourableConditions?: EntryBody[];
  cropsWithoutAnomalyList?: CropItemBody[];
};

type EntryList = 'emergenceWindows' | 'favourableConditions';

const TERMINAL_CROP_FIELDS: Readonly<Record<string, Record<string, unknown>>> =
  {
    harvested: { growthStatus: 'harvested' },
    dead: { growthStatus: 'dead' },
    removed: { instanceStatus: 'removed', removedAt: new Date() }
  };

const named = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  if (id === undefined) {
    assert.fail(`Nothing named ${name} was seeded`);
  }
  return id;
};

const namesIn = (list: string): string[] =>
  list
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name.length > 0);

const remedyPurposeOf = (value: string): RemedyPurpose => {
  const purpose = REMEDY_PURPOSES.find((candidate) => candidate === value);
  assert.exists(purpose, `Unknown remedy purpose "${value}"`);

  return purpose;
};

const purposesIn = (cell: string | undefined): RemedyPurpose[] =>
  namesIn(cell ?? '').map(remedyPurposeOf);

const seedCatalogPlant = async (
  world: AgroWorld,
  plantName: string,
  anomalies: readonly string[]
): Promise<void> => {
  const plant = await suite().seeders.plant.create({
    'identity.family': world.familyId,
    'identity.name.primary': plantName,
    ...(anomalies.length > 0 && { anomalies })
  });
  assert.exists(plant.id, `PlantSeeder created no plant "${plantName}"`);
  world.namedIds.set(plantName, plant.id);
};

const seedCropOf = async (
  world: AgroWorld,
  cropName: string,
  plantName: string,
  bedName: string,
  fields: Record<string, unknown> = {}
): Promise<void> => {
  const cropId = random.uuid();
  world.bedId = named(world, bedName);
  await seedCropInCurrentBed(world, {
    _id: toMongoId(cropId),
    plantId: toMongoId(named(world, plantName)),
    ...fields
  });
  world.namedIds.set(cropName, cropId);
};

const storedFieldsOf = async (
  collection: string,
  id: string
): Promise<Record<string, unknown>> => {
  const document = await rawCollection(collection).findOne({
    _id: toMongoId(id)
  });
  if (!document) {
    assert.fail(`No ${collection} document ${id}`);
  }
  return document;
};

const storedIdOf = (value: unknown): string => {
  assert.exists(value, 'The stored document has no id');
  return fromMongoId(value);
};

const expectedItemOf = async (cropId: string): Promise<CropItemBody> => {
  const crop = await storedFieldsOf('plant_instances', cropId);
  const bedId = storedIdOf(crop.bedId);
  const plantId = storedIdOf(crop.plantId);
  const bed = await storedBed(bedId);
  const plant = await storedFieldsOf('plants', plantId);

  return {
    plantInstanceId: cropId,
    bedId,
    plantId,
    plantSlug: String(plant.slug),
    warnings: bed.environment === 'greenhouse' ? ['greenhouse'] : []
  };
};

const byBedThenCrop = (left: CropItemBody, right: CropItemBody): number =>
  left.bedId.localeCompare(right.bedId) ||
  left.plantInstanceId.localeCompare(right.plantInstanceId);

const assertExactCrops = async (
  world: AgroWorld,
  actual: readonly CropItemBody[],
  cropNames: string
): Promise<void> => {
  const expected = await Promise.all(
    namesIn(cropNames).map((name) => expectedItemOf(named(world, name)))
  );

  assert.deepStrictEqual(actual, [...expected].sort(byBedThenCrop));
};

const responseOutlook = async (world: AgroWorld): Promise<OutlookBody> =>
  (await currentResponse(world)).body as OutlookBody;

const entryIn = async (
  world: AgroWorld,
  list: EntryList,
  slug: string
): Promise<EntryBody> => {
  const entry = (await responseOutlook(world))[list]?.find(
    (item) => item.slug === slug
  );
  if (entry === undefined) {
    assert.fail(`The outlook has no ${list} entry for ${slug}`);
  }
  return entry;
};

const onlyEntryOf = async (
  world: AgroWorld,
  slug: string
): Promise<EntryBody> => {
  const outlook = await responseOutlook(world);
  const entries = [
    ...(outlook.emergenceWindows ?? []),
    ...(outlook.favourableConditions ?? [])
  ].filter((entry) => entry.slug === slug);
  const [entry, ...others] = entries;
  if (entry === undefined || others.length > 0) {
    assert.fail(`"${slug}" must be in exactly one outlook list; name the list`);
  }

  return entry;
};

Given(
  'a catalog plant {string} names the anomalies {string}',
  async function (this: AgroWorld, plantName: string, anomalies: string) {
    await seedCatalogPlant(this, plantName, namesIn(anomalies));
  }
);

Given(
  'a catalog plant {string} without an anomaly list',
  async function (this: AgroWorld, plantName: string) {
    await seedCatalogPlant(this, plantName, []);
  }
);

Given(
  'plant {string} is retired from the catalog',
  async function (this: AgroWorld, plantName: string) {
    await softDeleteDocument('plants', named(this, plantName), {
      status: PlantStatus.DELETED,
      deletedAt: new Date().toISOString()
    });
  }
);

Given(
  'a crop {string} of plant {string} grows in bed {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    plantName: string,
    bedName: string
  ) {
    await seedCropOf(this, cropName, plantName, bedName);
  }
);

Given(
  'a {word} crop {string} of plant {string} grows in bed {string}',
  async function (
    this: AgroWorld,
    state: string,
    cropName: string,
    plantName: string,
    bedName: string
  ) {
    const fields = TERMINAL_CROP_FIELDS[state];
    assert.exists(fields, `Unknown crop state "${state}"`);
    await seedCropOf(this, cropName, plantName, bedName, fields);
  }
);

Given(
  'bed {string} is soft-deleted',
  async function (this: AgroWorld, bedName: string) {
    await softDeleteDocument('beds', named(this, bedName), {
      deleted: true,
      deletedAt: new Date().toISOString()
    });
  }
);

Given(
  'the anomaly {string} has the remedy links:',
  async function (this: AgroWorld, slug: string, table: DataTable) {
    const anomaly = await rawCollection('anomalies').findOne({ slug });
    assert.exists(anomaly, `No seeded anomaly "${slug}"`);
    const remedies = table.hashes().map((row) => {
      const purposes = purposesIn(row.purposes);

      return {
        input: (row.input ?? '').trim(),
        ...(purposes.length > 0 && { purposes })
      };
    });

    await updateStoredDocument('anomalies', storedIdOf(anomaly._id), {
      $set: { remedies }
    });
  }
);

Then(
  'the outlook window of {string} should affect exactly the crops {string}',
  async function (this: AgroWorld, slug: string, cropNames: string) {
    const { affectedCrops } = await entryIn(this, 'emergenceWindows', slug);

    await assertExactCrops(this, affectedCrops, cropNames);
  }
);

Then(
  'the favourable conditions of {string} should affect exactly the crops {string}',
  async function (this: AgroWorld, slug: string, cropNames: string) {
    const { affectedCrops } = await entryIn(this, 'favourableConditions', slug);

    await assertExactCrops(this, affectedCrops, cropNames);
  }
);

Then(
  'the outlook should list exactly the crops without an anomaly list {string}',
  async function (this: AgroWorld, cropNames: string) {
    const { cropsWithoutAnomalyList } = await responseOutlook(this);
    assert.isArray(cropsWithoutAnomalyList);

    await assertExactCrops(this, cropsWithoutAnomalyList ?? [], cropNames);
  }
);

Then(
  'the outlook attention of {string} should be {string}',
  async function (this: AgroWorld, slug: string, attention: string) {
    assert.strictEqual((await onlyEntryOf(this, slug)).attention, attention);
  }
);

Then(
  'the outlook remedies of {string} should be:',
  async function (this: AgroWorld, slug: string, table: DataTable) {
    const expected = await Promise.all(
      table.hashes().map(async (row) => {
        const input = (row.slug ?? '').trim();
        const stored = await rawCollection('gardenInputs').findOne({
          slug: input
        });
        assert.exists(stored, `No seeded garden input "${input}"`);

        return {
          slug: input,
          name: String(stored.name),
          purposes: purposesIn(row.purposes)
        };
      })
    );

    assert.deepStrictEqual((await onlyEntryOf(this, slug)).remedies, expected);
  }
);

Then(
  'the outlook remedies of {string} should be empty',
  async function (this: AgroWorld, slug: string) {
    assert.deepStrictEqual((await onlyEntryOf(this, slug)).remedies, []);
  }
);
