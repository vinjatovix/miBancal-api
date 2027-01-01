import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import { assertBedType } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { BedSeeder } from '../shared/seeders/index.js';
import { currentSeedLotId } from './seedLots.steps.js';
import {
  cropIdsOf,
  currentResponse,
  historyInto,
  prepareRequest,
  rawCollection,
  seedCropInCurrentBed,
  storedBed,
  suite,
  tokenFor,
  type AgroWorld
} from './utils/index.js';

type TransplantEntry = {
  transplantedAt: string;
  fromBedId: string;
  fromLocationId?: string;
  toBedId: string;
  toLocationId?: string;
};

type CropBody = {
  id: string;
  bedId: string;
  position?: { x: number; y: number };
  transplants?: TransplantEntry[];
} & Record<string, unknown>;

type StoredCrop = {
  bedId: unknown;
  position?: { x: number; y: number };
  version: number;
} & Record<string, unknown>;

const UNTYPED = 'untyped';

const named = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  if (id === undefined) {
    assert.fail(`Nothing named ${name} was seeded`);
  }
  return id;
};

const namesIn = (list: string): string[] =>
  list.split(',').map((name) => name.trim());

const storedCrop = async (
  world: AgroWorld,
  cropName: string
): Promise<StoredCrop> => {
  const crop = await rawCollection('plant_instances').findOne({
    _id: toMongoId(named(world, cropName))
  });
  if (!crop) {
    assert.fail(`Crop ${cropName} not found`);
  }
  return crop as unknown as StoredCrop;
};

const responseCrops = async (world: AgroWorld): Promise<CropBody[]> => {
  const body: unknown = (await currentResponse(world)).body;
  assert.isArray(body, 'the response is not a list of crops');
  return body as CropBody[];
};

const responseCrop = async (
  world: AgroWorld,
  cropName: string
): Promise<CropBody> => {
  const id = named(world, cropName);
  const crop = (await responseCrops(world)).find((item) => item.id === id);
  if (crop === undefined) {
    assert.fail(`Crop ${cropName} is not in the response`);
  }
  return crop;
};

const seedNamedCrop = async (
  world: AgroWorld,
  cropName: string,
  bedName: string,
  fields: Record<string, unknown>
): Promise<void> => {
  world.bedId = named(world, bedName);
  const cropId = random.uuid();
  await seedCropInCurrentBed(world, { _id: toMongoId(cropId), ...fields });
  world.namedIds.set(cropName, cropId);
};

const positionFields = (
  x: number,
  y: number
): { position: { x: number; y: number } } => ({ position: { x, y } });

Given(
  'a {word} bed {string} of {int} by {int} cm exists in location {string}',
  async function (
    this: AgroWorld,
    bedType: string,
    name: string,
    width: number,
    height: number,
    locationName: string
  ) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'user')
    ).createOne({
      name,
      locationId: named(this, locationName),
      width,
      height,
      ...(bedType === UNTYPED ? {} : { bedType: assertBedType(bedType) })
    });

    this.namedIds.set(name, bed.id);
  }
);

Given(
  'a round bed {string} of {int} cm exists in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    diameter: number,
    locationName: string
  ) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'user')
    ).createOne({
      name,
      locationId: named(this, locationName),
      width: diameter,
      height: diameter,
      shape: { kind: 'circle' }
    });

    this.namedIds.set(name, bed.id);
  }
);

Given(
  'a {word} crop {string} sown on {string} grows in bed {string} at {int}, {int}',
  async function (
    this: AgroWorld,
    growthStatus: string,
    cropName: string,
    sownAt: string,
    bedName: string,
    x: number,
    y: number
  ) {
    await seedNamedCrop(this, cropName, bedName, {
      growthStatus,
      sownAt,
      ...positionFields(x, y)
    });
  }
);

Given(
  'a {word} crop {string} of the plant {string} sown on {string} grows in bed {string}',
  async function (
    this: AgroWorld,
    growthStatus: string,
    cropName: string,
    plantName: string,
    sownAt: string,
    bedName: string
  ) {
    await seedNamedCrop(this, cropName, bedName, {
      plantId: toMongoId(named(this, plantName)),
      growthStatus,
      sownAt
    });
  }
);

Given(
  'a seeded crop {string} sown from the seed lot in hole {string} on {string} grows in bed {string} at {int}, {int}',
  async function (
    this: AgroWorld,
    cropName: string,
    holeId: string,
    sownAt: string,
    bedName: string,
    x: number,
    y: number
  ) {
    await seedNamedCrop(this, cropName, bedName, {
      growthStatus: 'seeded',
      sownAt,
      seedLotId: toMongoId(currentSeedLotId(this)),
      holeId,
      ...positionFields(x, y)
    });
  }
);

Given(
  'a bought seedling {string} sown on {string} and planted on {string} grows in bed {string} at {int}, {int}',
  async function (
    this: AgroWorld,
    cropName: string,
    sownAt: string,
    plantedAt: string,
    bedName: string,
    x: number,
    y: number
  ) {
    await seedNamedCrop(this, cropName, bedName, {
      sownAt,
      boughtSeedling: { plantedAt },
      ...positionFields(x, y)
    });
  }
);

Given(
  'a crop {string} sown on {string} grows in bed {string} at {int}, {int} after moves on {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    sownAt: string,
    bedName: string,
    x: number,
    y: number,
    days: string
  ) {
    const bed = await storedBed(named(this, bedName));
    await seedNamedCrop(this, cropName, bedName, {
      sownAt,
      ...positionFields(x, y),
      ...historyInto(bed, namesIn(days))
    });
  }
);

When(
  'I transplant the crops {string} on {string} to bed {string} in a row from {int}, {int} every {int} cm',
  async function (
    this: AgroWorld,
    cropNames: string,
    transplantedAt: string,
    bedName: string,
    originX: number,
    y: number,
    gapCm: number
  ) {
    const bedId = named(this, bedName);
    const items = await Promise.all(
      namesIn(cropNames).map(async (cropName, index) => ({
        id: named(this, cropName),
        version: (await storedCrop(this, cropName)).version,
        bedId,
        position: { x: originX + index * gapCm, y }
      }))
    );

    prepareRequest(this, {
      method: 'POST',
      route: '/api/v1/plant-instances/transplant',
      role: 'user',
      body: JSON.stringify({ transplantedAt, items })
    });
  }
);

When(
  'the signed-in gardener transplants on {string}:',
  async function (this: AgroWorld, transplantedAt: string, table: DataTable) {
    const moves = table
      .hashes()
      .flatMap(({ crops = '', bed = '' }) =>
        cropIdsOf(this, crops).map((id) => ({ id, bedId: named(this, bed) }))
      );
    const stored = await rawCollection('plant_instances')
      .find({ _id: { $in: moves.map(({ id }) => toMongoId(id)) } })
      .toArray();
    const versions = new Map(
      stored.map(({ _id, version }) => [fromMongoId(_id), version as number])
    );

    prepareRequest(this, {
      method: 'POST',
      route: '/api/v1/plant-instances/transplant',
      role: 'loggedIn',
      body: JSON.stringify({
        transplantedAt,
        items: moves.map((move) => ({
          ...move,
          version: versions.get(move.id) ?? 0
        }))
      })
    });
  }
);

When(
  'I transplant {int} crops on {string} to bed {string}',
  function (
    this: AgroWorld,
    count: number,
    transplantedAt: string,
    bedName: string
  ) {
    const items = Array.from({ length: count }, () => ({
      id: random.uuid(),
      version: 0,
      bedId: named(this, bedName)
    }));

    prepareRequest(this, {
      method: 'POST',
      route: '/api/v1/plant-instances/transplant',
      role: 'user',
      body: JSON.stringify({ transplantedAt, items })
    });
  }
);

Then(
  'the response should list the crops {string} in order',
  async function (this: AgroWorld, cropNames: string) {
    const ids = (await responseCrops(this)).map((crop) => crop.id);
    assert.deepEqual(
      ids,
      namesIn(cropNames).map((name) => named(this, name))
    );
  }
);

Then(
  'the response crop {string} should be in bed {string} at {int}, {int}',
  async function (
    this: AgroWorld,
    cropName: string,
    bedName: string,
    x: number,
    y: number
  ) {
    const crop = await responseCrop(this, cropName);
    assert.strictEqual(crop.bedId, named(this, bedName));
    assert.deepEqual(crop.position, { x, y });
  }
);

Then(
  'the response crop {string} should come from the seed lot',
  async function (this: AgroWorld, cropName: string) {
    const crop = await responseCrop(this, cropName);
    assert.strictEqual(crop.seedLotId, currentSeedLotId(this));
  }
);

Then(
  'the response crop {string} should hold {string} as {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    value: string,
    field: string
  ) {
    const crop = await responseCrop(this, cropName);
    assert.strictEqual(crop[field], value);
  }
);

Then(
  'the response crop {string} should record a move from bed {string} in {string} to bed {string} in {string} on {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    originName: string,
    originLocation: string,
    targetName: string,
    targetLocation: string,
    day: string
  ) {
    const crop = await responseCrop(this, cropName);
    assert.deepEqual(crop.transplants?.at(-1), {
      transplantedAt: day,
      fromBedId: named(this, originName),
      fromLocationId: named(this, originLocation),
      toBedId: named(this, targetName),
      toLocationId: named(this, targetLocation)
    });
  }
);

Then(
  'the response crop {string} should list its moves on the days {string}',
  async function (this: AgroWorld, cropName: string, days: string) {
    const crop = await responseCrop(this, cropName);
    assert.deepEqual(
      (crop.transplants ?? []).map((entry) => entry.transplantedAt),
      namesIn(days)
    );
  }
);

Then(
  'the stored crop {string} should be in bed {string} at {int}, {int}',
  async function (
    this: AgroWorld,
    cropName: string,
    bedName: string,
    x: number,
    y: number
  ) {
    const crop = await storedCrop(this, cropName);
    assert.strictEqual(fromMongoId(crop.bedId), named(this, bedName));
    assert.deepEqual(crop.position, { x, y });
  }
);

Then(
  'the stored crop {string} should be in bed {string} without a position',
  async function (this: AgroWorld, cropName: string, bedName: string) {
    const crop = await storedCrop(this, cropName);
    assert.strictEqual(fromMongoId(crop.bedId), named(this, bedName));
    assert.notProperty(crop, 'position');
  }
);

Then(
  'the stored crops {string} should still be in bed {string} at version {int}',
  async function (
    this: AgroWorld,
    cropNames: string,
    bedName: string,
    version: number
  ) {
    const stored = await Promise.all(
      namesIn(cropNames).map(async (cropName) => ({
        cropName,
        crop: await storedCrop(this, cropName)
      }))
    );

    for (const { cropName, crop } of stored) {
      assert.strictEqual(
        fromMongoId(crop.bedId),
        named(this, bedName),
        `${cropName} left bed ${bedName}`
      );
      assert.strictEqual(crop.version, version, `${cropName} version`);
    }
  }
);

Then(
  'the stored crop {string} should hold {string} as {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    value: string,
    field: string
  ) {
    const crop = await storedCrop(this, cropName);
    assert.strictEqual(crop[field], value);
  }
);

Then(
  'the bed {string} should hold {int} active crops',
  async function (this: AgroWorld, bedName: string, expected: number) {
    const count = await rawCollection('plant_instances').countDocuments({
      bedId: toMongoId(named(this, bedName)),
      instanceStatus: 'active'
    });
    assert.strictEqual(count, expected);
  }
);

Then(
  'the beds {string} should be stored at version {int}',
  async function (this: AgroWorld, bedNames: string, version: number) {
    const stored = await Promise.all(
      namesIn(bedNames).map(async (bedName) => ({
        bedName,
        bed: await storedBed(named(this, bedName))
      }))
    );

    for (const { bedName, bed } of stored) {
      assert.strictEqual(bed.version, version, `bed ${bedName} version`);
    }
  }
);

Given(
  'the bed {string} has been deleted',
  async function (this: AgroWorld, bedName: string) {
    await rawCollection('beds').updateOne(
      { _id: toMongoId(named(this, bedName)) },
      { $set: { deleted: true, deletedAt: new Date() } }
    );
  }
);

Given(
  'the bed {string} belongs to another user',
  async function (this: AgroWorld, bedName: string) {
    await rawCollection('beds').updateOne(
      { _id: toMongoId(named(this, bedName)) },
      { $set: { userId: toMongoId(random.uuid()) } }
    );
  }
);
