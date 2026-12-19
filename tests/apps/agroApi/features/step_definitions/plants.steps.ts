import { DataTable, Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import { up as backfillPlantGenus } from '../../../../../migrations/scripts/20261031130000-backfill-plant-genus.js';
import { PlantStatus } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantStatus.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  PlantThermalBuilder,
  ThermalMilestoneMother
} from '../../../../Contexts/Agro/Plants/domain/mothers/PlantThermalBuilder.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';

import {
  assertDocumentUnchanged,
  currentResponse,
  plantOverrides,
  prepareRequest,
  rawCollection,
  recordDocument,
  softDeleteDocument,
  suite,
  updateStoredDocument,
  type AgroWorld
} from './utils/index.js';

const createPlants = async (world: AgroWorld): Promise<void> => {
  const [plant] = await suite().seeders.plant.createMany(2, {
    'identity.family': world.familyId
  });
  assert.exists(plant, 'PlantSeeder created no plants');

  world.plantId = plant.id;
};

Given('a plant exists', async function (this: AgroWorld) {
  await createPlants(this);
});

Given(
  'a plant exists with scientific name {string}',
  async function (this: AgroWorld, scientificName: string) {
    const plant = await suite().seeders.plant.create({
      'identity.family': this.familyId,
      'identity.scientificName': scientificName
    });
    assert.exists(plant.id, 'PlantSeeder created no plant');

    this.plantId = plant.id;
  }
);

Given(
  'a plant exists with an extra stored field {string}',
  async function (this: AgroWorld, field: string) {
    await createPlants(this);
    await updateStoredDocument('plants', this.plantId as string, {
      $set: { [field]: 'stored outside the contract' }
    });
  }
);

Given(
  'a stored plant is missing the required field {string}',
  async function (this: AgroWorld, field: string) {
    await createPlants(this);
    await updateStoredDocument('plants', this.plantId as string, {
      $unset: { [field]: '' }
    });
  }
);

Given('a plant with optional details exists', async function (this: AgroWorld) {
  const plant = await suite().seeders.plant.create({
    'identity.family': this.familyId,
    'phenology.flowering.pollination': {
      types: ['self', 'insect'],
      agents: ['bee']
    },
    'phenology.harvest.description': 'Pick when ripe',
    'knowledge.watering': { frequency: 'weekly', conditions: ['dry soil'] },
    'knowledge.ecology': { strategicBenefits: ['Attracts pollinators'] },
    'knowledge.propagation.methods': {
      seed: { seasons: ['spring'] },
      division: { seasons: ['autumn'] }
    }
  });

  this.plantId = plant.id;
});

// A family id that matches no stored family (not even a UUID), as legacy
// data may hold: creating a plant checks its family, so it is stored after.
const MISSING_FAMILY_ID = 'fam_test';

Given(
  'a plant exists whose family does not exist',
  async function (this: AgroWorld) {
    this.familyId = (await suite().seeders.family.create()).id;
    await createPlants(this);
    await updateStoredDocument('plants', this.plantId as string, {
      $set: { 'identity.family': MISSING_FAMILY_ID }
    });
  }
);

Given(
  'plants exist from {int} families',
  async function (this: AgroWorld, count: number) {
    const families = await suite().seeders.family.createMany(count);

    for (const family of families) {
      const overrides = { 'identity.family': family.id };
      await suite().seeders.plant.createMany(2, overrides); // NOSONAR: inserted family by family; unsorted listings return insertion order
    }
  }
);

Given('multiple plants exists', async function (this: AgroWorld) {
  await createPlants(this);
});

Given('no plants exist', async function () {
  await suite().environmentArranger.arrange();
});

Given(
  'the following plants exist:',
  async function (this: AgroWorld, dataTable: DataTable) {
    for (const row of dataTable.hashes()) {
      const overrides = plantOverrides(this, row);
      const plant = await suite().seeders.plant.create(overrides); // NOSONAR: rows inserted in table order; their time-ordered ids then list in table order

      assert.exists(plant.id, `PlantSeeder failed for "${row.name}"`);
    }
  }
);

const createSoftDeletedPlant = async (
  world: AgroWorld,
  overrides: Record<string, unknown> = {}
): Promise<void> => {
  const [plant] = await suite().seeders.plant.createMany(1, {
    'identity.family': world.familyId,
    ...overrides
  });
  assert.exists(plant, 'PlantSeeder created no plants');

  const plantIdStr = plant.id.toString();

  world.storedDocument = await softDeleteDocument('plants', plantIdStr, {
    status: PlantStatus.DELETED,
    deletedAt: new Date().toISOString()
  });
  world.plantId = plantIdStr;
};

const seedNamedPlants = async (
  world: AgroWorld,
  dataTable: DataTable,
  ids: readonly string[] = []
): Promise<void> => {
  for (const [index, { key, ...row }] of dataTable.hashes().entries()) {
    const id = ids[index];
    const overrides = { ...plantOverrides(world, row), ...(id && { id }) };
    const plant = await suite().seeders.plant.create(overrides); // NOSONAR: rows inserted in table order so each scenario controls it

    world.namedIds.set(key ?? (row.name as string), plant.id);
  }
};

Given(
  'the following named plants exist:',
  async function (this: AgroWorld, dataTable: DataTable) {
    await seedNamedPlants(this, dataTable);
  }
);

Given(
  'the following named plants exist, stored in descending id order:',
  async function (this: AgroWorld, dataTable: DataTable) {
    const descendingIds = dataTable
      .hashes()
      .map(() => random.uuid())
      .sort((a, b) => b.localeCompare(a));

    await seedNamedPlants(this, dataTable, descendingIds);
  }
);

Given(
  'a soft-deleted plant named {string} exists',
  async function (this: AgroWorld, name: string) {
    await createSoftDeletedPlant(this, { 'identity.name.primary': name });

    this.namedIds.set(name, this.plantId as string);
  }
);

When(
  'I list the plants with {int} ids',
  function (this: AgroWorld, count: number) {
    const ids = Array.from({ length: count }, () => random.uuid()).join(',');
    prepareRequest(this, {
      method: 'GET',
      route: `/api/v1/plants?filter[id][in]=${ids}`
    });
  }
);

Then(
  'the listed plants should be exactly {string}',
  async function (this: AgroWorld, names: string) {
    const body = (await currentResponse(this)).body as {
      data?: { id: string }[];
    };
    assert.isArray(body.data, 'The response has no list of plants');
    const expected = names
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name !== '')
      .map((name) => {
        const id = this.namedIds.get(name);
        assert.exists(id, `No plant named "${name}" was seeded`);

        return id;
      });

    assert.sameMembers(
      (body.data ?? []).map((plant) => plant.id),
      expected
    );
  }
);

Given('a soft-deleted plant exists', async function (this: AgroWorld) {
  await createSoftDeletedPlant(this);
});

Given(
  'a soft-deleted plant exists with scientific name {string}',
  async function (this: AgroWorld, scientificName: string) {
    await createSoftDeletedPlant(this, {
      'identity.scientificName': scientificName
    });
  }
);

Given(
  'a plant naming the anomaly {string} exists',
  async function (this: AgroWorld, slug: string) {
    const plant = await suite().seeders.plant.create({
      'identity.family': this.familyId,
      anomalies: [slug]
    });
    assert.exists(plant.id, 'PlantSeeder created no plant');

    this.plantId = plant.id;
  }
);

Given(
  'a soft-deleted plant naming the anomaly {string} exists',
  async function (this: AgroWorld, slug: string) {
    await createSoftDeletedPlant(this, { anomalies: [slug] });
  }
);

Given(
  'a legacy plant without genus exists with scientific name {string}',
  async function (this: AgroWorld, scientificName: string) {
    const [plant] = await suite().seeders.plant.createMany(1, {
      'identity.family': this.familyId,
      'identity.scientificName': scientificName
    });
    assert.exists(plant, 'PlantSeeder created no plant for legacy genus test');
    await updateStoredDocument('plants', plant.id.toString(), {
      $unset: { 'identity.genus': '' }
    });
    // The genus back-fill runs once at BeforeAll on an empty database, so a
    // legacy plant seeded inside the scenario must be back-filled here, the
    // same way production runs the migration (idempotent; the hybrid case
    // derives no genus and stays untouched).
    await backfillPlantGenus(suite().client.db());
    this.plantId = plant.id.toString();
  }
);

When('I get the plant', function (this: AgroWorld) {
  if (!this.plantId) {
    throw new TypeError('plantId not set');
  }

  prepareRequest(this, {
    method: 'GET',
    route: `/api/v1/plants/${this.plantId}`
  });
});

Then('the plant should be unchanged', async function (this: AgroWorld) {
  await assertDocumentUnchanged(this, 'plants', this.plantId);
});

type PlantIdentityBody = { identity?: { family?: unknown } };

const familyOf = (plant: unknown): unknown =>
  (plant as PlantIdentityBody).identity?.family;

Then(
  'the plant family should be the summary of the stored family',
  async function (this: AgroWorld) {
    const body: unknown = (await currentResponse(this)).body;

    assert.deepStrictEqual(familyOf(body), {
      id: this.familyId,
      name: this.familyName,
      slug: this.familySlug
    });
  }
);

Then(
  'the plant family should be the plain id {string}',
  async function (this: AgroWorld, familyId: string) {
    const body: unknown = (await currentResponse(this)).body;
    const expected = familyId.replace('<familyId>', this.familyId ?? '');

    assert.strictEqual(familyOf(body), expected);
  }
);

Then(
  'every listed plant should carry the summary of its own family',
  async function (this: AgroWorld) {
    const { data } = (await currentResponse(this)).body as {
      data: unknown[];
    };
    assert.isNotEmpty(data, 'The list has no plants to check');

    const stored = await rawCollection('families')
      .find({}, { projection: { name: 1, slug: 1 } })
      .toArray();
    const families = new Map(
      stored.map((family) => [
        String(fromMongoId(family._id)),
        { name: family.name, slug: family.slug }
      ])
    );

    for (const plant of data) {
      const { id = '' } = (familyOf(plant) ?? {}) as { id?: string };
      const family = families.get(id);

      assert.exists(family, 'A plant was sent without its family summary');
      assert.deepStrictEqual(familyOf(plant), { id, ...family });
    }
  }
);

// Columns `type`, `url`, `title`, `source`; an empty cell leaves the key out.
const tableRecords = (dataTable: DataTable): Record<string, string>[] =>
  dataTable
    .hashes()
    .map((row) =>
      Object.fromEntries(Object.entries(row).filter(([, cell]) => cell !== ''))
    );

Given(
  'a plant exists with the resources:',
  async function (this: AgroWorld, dataTable: DataTable) {
    const plant = await suite().seeders.plant.create({
      'identity.family': this.familyId,
      'knowledge.resources': tableRecords(dataTable)
    });
    assert.exists(plant.id, 'PlantSeeder created no plant');

    this.plantId = plant.id;
  }
);

const imageOf = (plant: unknown): unknown =>
  (plant as { image?: unknown }).image;

const listedImages = async (world: AgroWorld): Promise<unknown[]> => {
  const { data } = (await currentResponse(world)).body as { data: unknown[] };
  assert.isNotEmpty(data, 'The list has no plants to check');

  return data.map(imageOf);
};

// A single row `url`, `title`, `source`; an empty cell means the key is absent.
const expectedImage = (dataTable: DataTable): Record<string, string> => {
  const [image] = tableRecords(dataTable);
  assert.exists(image, 'The table has no image row');

  return image;
};

Then(
  'the plant image should be:',
  async function (this: AgroWorld, dataTable: DataTable) {
    const body: unknown = (await currentResponse(this)).body;

    assert.deepStrictEqual(imageOf(body), expectedImage(dataTable));
  }
);

Then(
  'every listed plant image should be:',
  async function (this: AgroWorld, dataTable: DataTable) {
    const expected = expectedImage(dataTable);

    for (const image of await listedImages(this)) {
      assert.deepStrictEqual(image, expected);
    }
  }
);

Then('no plant should be stored with id {string}', async function (id: string) {
  const stored = await rawCollection('plants').countDocuments({
    _id: toMongoId(id)
  });

  assert.strictEqual(stored, 0, `A plant ${id} was stored`);
});

Given('a plant with a sowing block exists', async function (this: AgroWorld) {
  const plant = await suite().seeders.plant.create({
    'identity.family': this.familyId
  });
  assert.exists(plant.id, 'PlantSeeder created no plant');

  this.plantId = plant.id;
});

Given(
  'a plant without a sowing block exists',
  async function (this: AgroWorld) {
    const plant = await suite().seeders.plant.createWithoutSowing({
      'identity.family': this.familyId
    });
    assert.exists(plant.id, 'PlantSeeder created no sowing-free plant');

    this.plantId = plant.id;
  }
);

Given(
  'a plant that sows in {int} exists',
  async function (this: AgroWorld, month: number) {
    const plant = await suite().seeders.plant.create({
      'identity.family': this.familyId,
      'phenology.sowing.months': [month]
    });
    assert.exists(plant.id, 'PlantSeeder created no plant');

    this.plantId = plant.id;
  }
);

const storedPhenology = async (
  id: string
): Promise<Record<string, unknown>> => {
  const doc = await rawCollection('plants').findOne({ _id: toMongoId(id) });
  assert.exists(doc, `No stored plant ${id}`);

  const { phenology } = doc as { phenology?: Record<string, unknown> };
  assert.exists(phenology, `Stored plant ${id} has no phenology`);

  return phenology;
};

Then(
  'the stored plant should have no sowing block',
  async function (this: AgroWorld) {
    const phenology = await storedPhenology(this.plantId as string);

    assert.notProperty(
      phenology,
      'sowing',
      'The stored document still has phenology.sowing'
    );
  }
);

Then(
  'the stored plant should keep its sowing block',
  async function (this: AgroWorld) {
    const phenology = await storedPhenology(this.plantId as string);

    assert.property(
      phenology,
      'sowing',
      'The stored document lost phenology.sowing'
    );
  }
);

Then(
  'no sowing should be stored for plant {string}',
  async function (id: string) {
    const phenology = await storedPhenology(id);

    assert.notProperty(
      phenology,
      'sowing',
      `The stored plant ${id} still has phenology.sowing`
    );
  }
);

const responsePhenology = async (
  world: AgroWorld
): Promise<Record<string, unknown>> => {
  const body = (await currentResponse(world)).body as {
    phenology?: Record<string, unknown>;
  };
  assert.exists(body.phenology, 'Response has no phenology');

  return body.phenology;
};

Then(
  'the response phenology should omit sowing',
  async function (this: AgroWorld) {
    const phenology = await responsePhenology(this);

    assert.notProperty(phenology, 'sowing', 'Response still carries sowing');
    assert.property(phenology, 'flowering');
    assert.property(phenology, 'harvest');
  }
);

Then(
  'the response phenology should include sowing',
  async function (this: AgroWorld) {
    const phenology = await responsePhenology(this);

    assert.property(phenology, 'sowing', 'Response is missing sowing');
  }
);

const seedThermalPlant = async (
  world: AgroWorld,
  builder: PlantThermalBuilder
): Promise<void> => {
  const thermal = builder.buildPrimitives();
  const plant = await suite().seeders.plant.createWithThermal(thermal, {
    'identity.family': world.familyId
  });
  assert.exists(
    plant.id,
    'PlantSeeder created no plant with a thermal profile'
  );

  world.plantId = plant.id;
  await recordDocument(world, 'plants', plant.id);
};

Given(
  'a plant with a thermal profile exists',
  async function (this: AgroWorld) {
    await seedThermalPlant(this, PlantThermalBuilder.tomato());
  }
);

Given(
  'a plant with a two-milestone thermal profile exists',
  async function (this: AgroWorld) {
    await seedThermalPlant(
      this,
      PlantThermalBuilder.tomato().withMilestones([
        ThermalMilestoneMother.floweringFromSowing(),
        ThermalMilestoneMother.harvestFromTransplant()
      ])
    );
  }
);

Given(
  'a plant with an approximate harvest milestone exists',
  async function (this: AgroWorld) {
    await seedThermalPlant(
      this,
      PlantThermalBuilder.tomato().withApproximateHarvest()
    );
  }
);

Given(
  'a plant without a thermal profile exists',
  async function (this: AgroWorld) {
    const plant = await suite().seeders.plant.create({
      'identity.family': this.familyId
    });
    assert.exists(plant.id, 'PlantSeeder created no plant');
    assert.notProperty(plant.phenology, 'thermal');

    this.plantId = plant.id;
    await recordDocument(this, 'plants', plant.id);
  }
);

Given(
  'a soft-deleted plant with a thermal profile exists',
  async function (this: AgroWorld) {
    await seedThermalPlant(this, PlantThermalBuilder.tomato());
    this.storedDocument = await softDeleteDocument(
      'plants',
      this.plantId as string,
      { status: PlantStatus.DELETED, deletedAt: new Date().toISOString() }
    );
  }
);

// Exact match, not a subset: a thermal change must prove which keys and
// list items are gone, not only which ones remain.
Then(
  'the response thermal profile should be',
  async function (this: AgroWorld, docString: string) {
    const phenology = await responsePhenology(this);

    assert.deepStrictEqual(phenology['thermal'], JSON.parse(docString));
  }
);

const responseThermalMilestone = async (
  world: AgroWorld,
  name: string
): Promise<Record<string, unknown>> => {
  const thermal = (await responsePhenology(world))['thermal'] as
    { milestones?: Array<Record<string, unknown>> } | undefined;
  const milestone = thermal?.milestones?.find(
    (item) => item['milestone'] === name
  );
  assert.exists(milestone, `Response thermal profile has no ${name} milestone`);

  return milestone;
};

Then(
  'the response thermal {word} milestone should be marked approximate',
  async function (this: AgroWorld, name: string) {
    const milestone = await responseThermalMilestone(this, name);

    assert.strictEqual(milestone['approximate'], true);
  }
);

Then(
  'the response thermal {word} milestone should carry no approximate flag',
  async function (this: AgroWorld, name: string) {
    const milestone = await responseThermalMilestone(this, name);

    assert.notProperty(milestone, 'approximate');
  }
);

Then(
  'the response phenology should omit thermal',
  async function (this: AgroWorld) {
    const phenology = await responsePhenology(this);

    assert.notProperty(phenology, 'thermal', 'Response still carries thermal');
    assert.property(phenology, 'flowering');
    assert.property(phenology, 'harvest');
  }
);

const storedThermal = async (
  id: string
): Promise<Record<string, unknown> | undefined> =>
  (await storedPhenology(id))['thermal'] as Record<string, unknown> | undefined;

Then(
  'the stored plant thermal profile should equal the response thermal profile',
  async function (this: AgroWorld) {
    const phenology = await responsePhenology(this);
    const stored = await storedThermal(this.plantId as string);

    assert.exists(stored, 'The stored document has no phenology.thermal');
    assert.deepStrictEqual(stored, phenology['thermal']);
  }
);

Then(
  'the stored plant should have no thermal profile',
  async function (this: AgroWorld) {
    const phenology = await storedPhenology(this.plantId as string);

    assert.notProperty(
      phenology,
      'thermal',
      'The stored document still has phenology.thermal'
    );
  }
);

Then(
  'the stored plant should keep its sowing, flowering and harvest',
  async function (this: AgroWorld) {
    const phenology = await storedPhenology(this.plantId as string);
    const seeded = (
      this.storedDocument as { phenology?: Record<string, unknown> } | undefined
    )?.phenology;
    assert.exists(seeded, 'No seeded plant document was recorded');

    for (const section of ['sowing', 'flowering', 'harvest']) {
      assert.deepStrictEqual(phenology[section], seeded[section]);
    }
  }
);

type ListedPlant = { id: string; phenology?: Record<string, unknown> };

Then(
  'every listed plant should send the thermal profile it has stored',
  async function (this: AgroWorld) {
    const { data } = (await currentResponse(this)).body as {
      data: ListedPlant[];
    };
    assert.isAtLeast(data.length, 2, 'The list has too few plants to check');

    const listedWithThermal = data.filter(
      (plant) => plant.phenology?.['thermal'] !== undefined
    );
    assert.lengthOf(listedWithThermal, 1, 'Expected one plant with thermal');

    const stored = await Promise.all(
      data.map((plant) => storedThermal(plant.id))
    );
    data.forEach((plant, index) => {
      assert.deepStrictEqual(plant.phenology?.['thermal'], stored[index]);
    });
  }
);

Then(
  'the stored plant still names the anomaly {string}',
  async function (this: AgroWorld, slug: string) {
    assert.exists(this.plantId, 'plantId not set');
    const stored = await rawCollection('plants').findOne({
      _id: toMongoId(this.plantId)
    });

    assert.exists(stored, `Plant ${this.plantId} not found`);
    assert.include(stored.anomalies as string[], slug);
  }
);

Then(
  'the stored plant has status {string}',
  async function (this: AgroWorld, status: string) {
    assert.exists(this.plantId, 'plantId not set');
    const stored = await rawCollection('plants').findOne({
      _id: toMongoId(this.plantId)
    });

    assert.exists(stored, `Plant ${this.plantId} not found`);
    assert.strictEqual(stored.status, status);
  }
);
