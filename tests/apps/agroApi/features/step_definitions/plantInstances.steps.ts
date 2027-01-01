import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import { CropGrowthStatus } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  currentResponse,
  DEFAULT_SOWN_AT,
  prepareRequest,
  rawCollection,
  seedCropInCurrentBed,
  seedTransplantedCropInCurrentBed,
  suite,
  type AgroWorld,
  valueAtPath
} from './utils/index.js';

/**
 * Seeds an active plant whose minimum planting spacing is `minSpacingCm`, so a
 * scenario can give crops distinct vital radii (`spacingCm.min / 2`). The
 * optimal frame (`spacingCm.max`) no longer drives collision, so it is set
 * equal to the minimum. Returns the new plant id without touching `plantId`.
 */
const seedPlantWithMinSpacing = async (
  world: AgroWorld,
  minSpacingCm: number
): Promise<string> => {
  const plant = await suite().seeders.plant.create({
    'identity.family': world.familyId,
    'traits.spacingCm.min': minSpacingCm,
    'traits.spacingCm.max': minSpacingCm
  });

  return plant.id;
};

Given('a crop exists in the bed', async function (this: AgroWorld) {
  await seedCropInCurrentBed(this, {});
});

Given(
  'a {word} crop exists in the bed',
  async function (this: AgroWorld, growthStatus: string) {
    assert.include(
      Object.values<string>(CropGrowthStatus),
      growthStatus,
      `Unknown growth status "${growthStatus}"`
    );
    await seedCropInCurrentBed(this, { growthStatus });
  }
);

Given(
  'a plant with min spacing {int} exists',
  async function (this: AgroWorld, minSpacingCm: number) {
    this.plantId = await seedPlantWithMinSpacing(this, minSpacingCm);
  }
);

Given(
  'a plant named {string} with min spacing {int} exists',
  async function (this: AgroWorld, name: string, minSpacingCm: number) {
    this.namedIds.set(name, await seedPlantWithMinSpacing(this, minSpacingCm));
  }
);

const namedPlantId = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  if (id === undefined) {
    assert.fail(`No plant named ${name}`);
  }
  return id;
};

When(
  'I place in the bed a {int} by {int} grid of crops {int} cm apart from {int}, {int} using the plants {string}',
  function (
    this: AgroWorld,
    columns: number,
    rows: number,
    gapCm: number,
    originX: number,
    originY: number,
    plantNames: string
  ) {
    const plantIds = plantNames
      .split(',')
      .map((name) => namedPlantId(this, name.trim()));
    const items = Array.from({ length: columns * rows }, (_, index) => ({
      id: random.uuid(),
      plantId: plantIds[index % plantIds.length],
      sownAt: DEFAULT_SOWN_AT,
      position: {
        x: originX + (index % columns) * gapCm,
        y: originY + Math.floor(index / columns) * gapCm
      }
    }));

    prepareRequest(this, {
      method: 'POST',
      route: '/api/v1/plant-instances/batch',
      role: 'user',
      body: JSON.stringify({ bedId: this.bedId, items })
    });
  }
);

Given(
  'a crop of a plant with min spacing {int} exists in the bed at {int}, {int}',
  async function (this: AgroWorld, minSpacingCm: number, x: number, y: number) {
    const neighborPlantId = await seedPlantWithMinSpacing(this, minSpacingCm);
    await seedCropInCurrentBed(this, {
      plantId: toMongoId(neighborPlantId),
      position: { x, y }
    });
  }
);

Given(
  'a crop that germinated on {string} exists in the bed',
  async function (this: AgroWorld, germinatedAt: string) {
    await seedCropInCurrentBed(this, { germinatedAt });
  }
);

Given(
  'a crop transplanted on {string} exists in the bed',
  async function (this: AgroWorld, day: string) {
    await seedTransplantedCropInCurrentBed(this, [day], {});
  }
);

Given(
  'a crop with variety and notes exists in the bed',
  async function (this: AgroWorld) {
    await seedCropInCurrentBed(this, {
      variety: 'Roma',
      notes: 'Near the edge'
    });
  }
);

Given(
  'a crop sown on {string} exists in the bed at {int}, {int}',
  async function (this: AgroWorld, sownAt: string, x: number, y: number) {
    await seedCropInCurrentBed(this, { sownAt, position: { x, y } });
  }
);

Given(
  'a crop with id {string} sown on {string} exists in the bed at {int}, {int}',
  async function (
    this: AgroWorld,
    id: string,
    sownAt: string,
    x: number,
    y: number
  ) {
    await seedCropInCurrentBed(this, {
      _id: toMongoId(id),
      sownAt,
      position: { x, y }
    });
  }
);

const boughtSeedlingFields = (
  id: string,
  sownAt: string,
  plantedAt: string,
  sownAtEstimated: boolean,
  nursery?: string
): Record<string, unknown> => ({
  _id: toMongoId(id),
  sownAt,
  boughtSeedling: {
    plantedAt,
    ...(sownAtEstimated && { sownAtEstimated }),
    ...(nursery !== undefined && { nursery })
  }
});

Given(
  'a bought seedling with id {string} sown on {string} and planted on {string} exists in the bed at {int}, {int}',
  async function (
    this: AgroWorld,
    id: string,
    sownAt: string,
    plantedAt: string,
    x: number,
    y: number
  ) {
    await seedCropInCurrentBed(this, {
      ...boughtSeedlingFields(id, sownAt, plantedAt, false),
      position: { x, y }
    });
  }
);

Given(
  'a bought seedling with id {string} with an estimated sowing day {string} and planted on {string} exists in the bed at {int}, {int}',
  async function (
    this: AgroWorld,
    id: string,
    sownAt: string,
    plantedAt: string,
    x: number,
    y: number
  ) {
    await seedCropInCurrentBed(this, {
      ...boughtSeedlingFields(id, sownAt, plantedAt, true),
      position: { x, y }
    });
  }
);

Given(
  'a bought seedling with id {string} sown on {string}, planted on {string} and bought at {string} exists in the bed at {int}, {int}',
  async function (
    this: AgroWorld,
    id: string,
    sownAt: string,
    plantedAt: string,
    nursery: string,
    x: number,
    y: number
  ) {
    await seedCropInCurrentBed(this, {
      ...boughtSeedlingFields(id, sownAt, plantedAt, false, nursery),
      position: { x, y }
    });
  }
);

Given(
  'a bought seedling with id {string} sown on {string}, planted on {string} and transplanted on {string} exists in the bed at {int}, {int}',
  async function (
    this: AgroWorld,
    id: string,
    sownAt: string,
    plantedAt: string,
    transplantedAt: string,
    x: number,
    y: number
  ) {
    await seedTransplantedCropInCurrentBed(this, [transplantedAt], {
      ...boughtSeedlingFields(id, sownAt, plantedAt, false),
      position: { x, y }
    });
  }
);

Given(
  'a crop with id {string} sown on {string} and transplanted on {string} exists in the bed at {int}, {int}',
  async function (
    this: AgroWorld,
    id: string,
    sownAt: string,
    transplantedAt: string,
    x: number,
    y: number
  ) {
    await seedTransplantedCropInCurrentBed(this, [transplantedAt], {
      _id: toMongoId(id),
      sownAt,
      position: { x, y }
    });
  }
);

Given(
  'a crop with id {string} sown on {string} and transplanted on the days {string} exists in the bed at {int}, {int}',
  async function (
    this: AgroWorld,
    id: string,
    sownAt: string,
    days: string,
    x: number,
    y: number
  ) {
    await seedTransplantedCropInCurrentBed(
      this,
      days.split(',').map((day) => day.trim()),
      { _id: toMongoId(id), sownAt, position: { x, y } }
    );
  }
);

Then(
  'the response crop should list its moves on the days {string}',
  async function (this: AgroWorld, days: string) {
    const body = (await currentResponse(this)).body as {
      transplants?: Array<{ transplantedAt: string }>;
    };
    assert.deepEqual(
      (body.transplants ?? []).map((entry) => entry.transplantedAt),
      days.split(',').map((day) => day.trim())
    );
  }
);

Then(
  'the listed crop {string} should list its moves on the days {string}',
  async function (this: AgroWorld, id: string, days: string) {
    const body: unknown = (await currentResponse(this)).body;
    const crops = (
      Array.isArray(body) ? body : (body as { data: unknown[] }).data
    ) as Array<{ id: string; transplants?: Array<{ transplantedAt: string }> }>;
    const crop = crops.find((item) => item.id === id);
    assert.exists(crop, `Crop ${id} is not listed`);
    assert.deepEqual(
      (crop?.transplants ?? []).map((entry) => entry.transplantedAt),
      days.split(',').map((day) => day.trim())
    );
  }
);

const assertStoredCropField = async (
  cropId: string,
  field: string,
  expected: unknown
): Promise<void> => {
  const crop = await rawCollection('plant_instances').findOne({
    _id: toMongoId(cropId)
  });
  assert.exists(crop, `Crop ${cropId} not found`);
  assert.strictEqual(
    valueAtPath(crop, field),
    expected,
    `Crop ${cropId} holds an unexpected ${field}`
  );
};

Then(
  'the stored crop should hold {string} as {string}',
  async function (this: AgroWorld, value: string, field: string) {
    if (!this.cropId) {
      assert.fail('cropId not set');
    }

    await assertStoredCropField(this.cropId, field, value);
  }
);

Then(
  'the crop with id {string} should hold {string} as {string}',
  async function (id: string, value: string, field: string) {
    await assertStoredCropField(id, field, value);
  }
);

Then(
  'the crop with id {string} should be at version {int}',
  async function (id: string, version: number) {
    await assertStoredCropField(id, 'version', version);
  }
);

Then(
  'the bed should hold {int} active crops',
  async function (this: AgroWorld, expected: number) {
    if (!this.bedId) {
      assert.fail('bedId not set');
    }

    const activeCount = await rawCollection('plant_instances').countDocuments({
      bedId: toMongoId(this.bedId),
      instanceStatus: 'active'
    });
    assert.strictEqual(activeCount, expected);
  }
);

Given(
  'a crop exists in the bed at {int}, {int}',
  async function (this: AgroWorld, x: number, y: number) {
    await seedCropInCurrentBed(this, { position: { x, y } });
  }
);

Then(
  'the bed stored version should be {int}',
  async function (this: AgroWorld, expectedVersion: number) {
    if (!this.bedId) {
      assert.fail('bedId not set');
    }

    const bed = await rawCollection('beds').findOne({
      _id: toMongoId(this.bedId)
    });
    assert.exists(bed, `Bed ${this.bedId} not found in database`);
    const actualVersion = (bed as { version?: number } | null)?.version;
    assert.strictEqual(
      actualVersion,
      expectedVersion,
      `Expected bed version to be ${expectedVersion} but got ${String(actualVersion)}`
    );
  }
);

Then('the response crop should be active', async function (this: AgroWorld) {
  const response = await currentResponse(this);
  const body = response.body as { instanceStatus?: string };
  assert.strictEqual(body.instanceStatus, 'active');
});

Then('the crop should be removed', async function (this: AgroWorld) {
  if (!this.cropId) {
    assert.fail('cropId not set');
  }

  const crop = await rawCollection('plant_instances').findOne({
    _id: toMongoId(this.cropId)
  });
  assert.exists(crop, `Crop ${this.cropId} not found`);
  const cropDoc = crop as {
    instanceStatus?: string;
    removedAt?: unknown;
  } | null;
  assert.strictEqual(cropDoc?.instanceStatus, 'removed');
  assert.exists(cropDoc?.removedAt);
});

const assertStoredCropLacks = async (
  cropId: string,
  fields: string
): Promise<void> => {
  const crop = await rawCollection('plant_instances').findOne({
    _id: toMongoId(cropId)
  });
  assert.exists(crop, `Crop ${cropId} not found`);
  for (const field of fields.split(',')) {
    assert.notNestedProperty(crop, field.trim());
  }
};

Then(
  'the stored crop should not have the fields {string}',
  async function (this: AgroWorld, fields: string) {
    if (!this.cropId) {
      assert.fail('cropId not set');
    }

    await assertStoredCropLacks(this.cropId, fields);
  }
);

Then(
  'the stored crop with id {string} should not have the fields {string}',
  async function (id: string, fields: string) {
    await assertStoredCropLacks(id, fields);
  }
);

Then(
  'the crop should not belong to the current bed',
  async function (this: AgroWorld) {
    if (!this.cropId || !this.bedId) {
      assert.fail('cropId or bedId not set');
    }

    const crop = await rawCollection('plant_instances').findOne({
      _id: toMongoId(this.cropId)
    });
    assert.exists(crop, `Crop ${this.cropId} not found`);
    assert.notDeepEqual(crop?.bedId, toMongoId(this.bedId));
  }
);

Then('the bed should have no active crops', async function (this: AgroWorld) {
  if (!this.bedId) {
    assert.fail('bedId not set');
  }

  const activeCount = await rawCollection('plant_instances').countDocuments({
    bedId: toMongoId(this.bedId),
    instanceStatus: 'active'
  });
  assert.strictEqual(activeCount, 0);
});

Given(
  'a crop with id {string} exists in the bed at {int}, {int}',
  async function (this: AgroWorld, id: string, x: number, y: number) {
    await seedCropInCurrentBed(this, {
      _id: toMongoId(id),
      position: { x, y }
    });
  }
);

Given(
  'a crop with id {string} and version {int} exists in the bed at {int}, {int}',
  async function (
    this: AgroWorld,
    id: string,
    version: number,
    x: number,
    y: number
  ) {
    await seedCropInCurrentBed(this, {
      _id: toMongoId(id),
      version,
      position: { x, y }
    });
  }
);

Given(
  'a removed crop with id {string} exists in the bed',
  async function (this: AgroWorld, id: string) {
    await seedCropInCurrentBed(this, {
      _id: toMongoId(id),
      instanceStatus: 'removed',
      removedAt: new Date().toISOString()
    });
  }
);

Then(
  /^the crop with id "([^"]+)" should be stored at (-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)$/,
  async function (id: string, xStr: string, yStr: string) {
    const x = Number(xStr);
    const y = Number(yStr);
    const crop = await rawCollection('plant_instances').findOne({
      _id: toMongoId(id)
    });
    assert.exists(crop, `Crop ${id} not found`);
    const pos = (crop as { position?: { x: number; y: number } } | null)
      ?.position;
    assert.strictEqual(pos?.x, x);
    assert.strictEqual(pos?.y, y);
  }
);

Then(
  'the crop should be stored at {int}, {int}',
  async function (this: AgroWorld, x: number, y: number) {
    if (!this.cropId) {
      assert.fail('cropId not set');
    }
    const crop = await rawCollection('plant_instances').findOne({
      _id: toMongoId(this.cropId)
    });
    assert.exists(crop, `Crop ${this.cropId} not found`);
    const pos = (crop as { position?: { x: number; y: number } } | null)
      ?.position;
    assert.strictEqual(pos?.x, x);
    assert.strictEqual(pos?.y, y);
  }
);

Then(
  'the crop with id {string} should be removed',
  async function (id: string) {
    const crop = await rawCollection('plant_instances').findOne({
      _id: toMongoId(id)
    });
    assert.exists(crop, `Crop ${id} not found`);
    const status = (crop as { instanceStatus?: string } | null)?.instanceStatus;
    assert.strictEqual(status, 'removed');
  }
);

Then('no crop should be stored with id {string}', async function (id: string) {
  const crop = await rawCollection('plant_instances').findOne({
    _id: toMongoId(id)
  });
  assert.isNull(crop, `Crop ${id} should not exist`);
});

Then(
  'the response array should contain {int} items',
  async function (this: AgroWorld, count: number) {
    const response = await currentResponse(this);
    const body: unknown = response.body;
    assert.isArray(body);
    assert.lengthOf(body as unknown[], count);
  }
);

Then(
  'the response array should contain crop with id {string} at {int}, {int}',
  async function (this: AgroWorld, id: string, x: number, y: number) {
    const response = await currentResponse(this);
    const body = response.body as Array<{
      id: string;
      position?: { x: number; y: number };
    }>;
    assert.isArray(body);
    const crop = body.find((c) => c.id === id);
    assert.exists(crop, `Crop ${id} not found in response array`);
    assert.strictEqual(crop?.position?.x, x);
    assert.strictEqual(crop?.position?.y, y);
  }
);
