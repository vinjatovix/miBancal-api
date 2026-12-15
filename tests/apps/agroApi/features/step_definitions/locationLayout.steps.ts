import { Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';
import type { Binary, Collection } from 'mongodb';
import request, { type Response } from 'supertest';

import { assertBedType } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { BedSeeder } from '../shared/seeders/index.js';
import { currentSeedLotId } from './seedLots.steps.js';
import {
  currentResponse,
  rawCollection,
  seedCropInCurrentBed,
  suite,
  tokenFor,
  type AgroWorld
} from './utils/index.js';

const LAYOUT_BED_SIZE = { width: 120, height: 200 } as const;

const namedId = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  if (id === undefined) {
    assert.fail(`Nothing named ${name} was seeded`);
  }
  return id;
};

const ROUND_SHAPE = { shape: { kind: 'circle' } } as const;

const seedNamedBed = async (
  world: AgroWorld,
  name: string,
  locationName: string,
  bedType: string,
  geometry: {
    width: number;
    height: number;
    shape?: { kind: 'circle' };
  } = LAYOUT_BED_SIZE
): Promise<string> => {
  const bed = await BedSeeder(
    suite().httpServer,
    tokenFor(world, 'user')
  ).createOne({
    name,
    locationId: namedId(world, locationName),
    ...geometry,
    ...(bedType === '' ? {} : { bedType: assertBedType(bedType) })
  });

  world.namedIds.set(name, bed.id);
  world.bedId = bed.id;

  return bed.id;
};

const DEGREES_IN_TURN = 360;

const northAngleOf = async (locationId: string): Promise<number> => {
  const location = await rawCollection('locations').findOne({
    _id: toMongoId(locationId)
  });
  const northAngle = (location as { northAngle?: unknown } | null)?.northAngle;
  return typeof northAngle === 'number' ? northAngle : 0;
};

// Placing a bed on the canvas is a location write; the scenario state is
// written to storage so the When step stays the only request under test.
const placeOnCanvas = async (
  bedId: string,
  x: number,
  y: number,
  rotation = 0,
  northAngle = 0
): Promise<void> => {
  await rawCollection('beds').updateOne(
    { _id: toMongoId(bedId) },
    {
      $set: {
        position: { x, y },
        rotation,
        netOrientation: (northAngle + rotation) % DEGREES_IN_TURN
      }
    }
  );
};

const seedNamedLocation = async (
  world: AgroWorld,
  name: string,
  details: { northAngle?: number } = {}
): Promise<void> => {
  const response: Response = await request(suite().httpServer)
    .post('/api/v1/locations')
    .set('Authorization', `Bearer ${tokenFor(world, 'user')}`)
    .send({
      id: random.uuid(),
      name,
      latitude: 40.4168,
      longitude: -3.7038,
      ...details
    })
    .expect(201);

  world.namedIds.set(name, (response.body as { id: string }).id);
};

Given(
  'a location named {string} exists',
  async function (this: AgroWorld, name: string) {
    await seedNamedLocation(this, name);
  }
);

Given(
  'a location named {string} with north angle {int} exists',
  async function (this: AgroWorld, name: string, northAngle: number) {
    await seedNamedLocation(this, name, { northAngle });
  }
);

Given(
  'a bed {string} of type {string} is placed at {int}, {int} in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    bedType: string,
    x: number,
    y: number,
    locationName: string
  ) {
    const bedId = await seedNamedBed(this, name, locationName, bedType);
    await placeOnCanvas(bedId, x, y);
  }
);

Given(
  'a bed {string} with no type is placed at {int}, {int} in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    x: number,
    y: number,
    locationName: string
  ) {
    const bedId = await seedNamedBed(this, name, locationName, '');
    await placeOnCanvas(bedId, x, y);
  }
);

Given(
  'a bed {string} with no type is placed at {int}, {int} rotated {int} in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    x: number,
    y: number,
    rotation: number,
    locationName: string
  ) {
    const bedId = await seedNamedBed(this, name, locationName, '');
    const northAngle = await northAngleOf(namedId(this, locationName));
    await placeOnCanvas(bedId, x, y, rotation, northAngle);
  }
);

Given(
  'a round bed {string} of {int} cm is placed at {int}, {int} in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    diameter: number,
    x: number,
    y: number,
    locationName: string
  ) {
    const bedId = await seedNamedBed(this, name, locationName, '', {
      width: diameter,
      height: diameter,
      ...ROUND_SHAPE
    });
    await placeOnCanvas(bedId, x, y);
  }
);

Given(
  'an unplaced round bed {string} of {int} cm exists in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    diameter: number,
    locationName: string
  ) {
    await seedNamedBed(this, name, locationName, '', {
      width: diameter,
      height: diameter,
      ...ROUND_SHAPE
    });
  }
);

Given(
  'an unplaced bed {string} with no type exists in location {string}',
  async function (this: AgroWorld, name: string, locationName: string) {
    await seedNamedBed(this, name, locationName, '');
  }
);

Given(
  'an unplaced bed {string} of type {string} exists in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    bedType: string,
    locationName: string
  ) {
    await seedNamedBed(this, name, locationName, bedType);
  }
);

Given(
  'a crop named {string} of the {word} plant grows in bed {string} at {int}, {int}',
  async function (
    this: AgroWorld,
    cropName: string,
    role: string,
    bedName: string,
    x: number,
    y: number
  ) {
    const plantId = role === 'source' ? this.sourcePlantId : this.targetPlantId;
    if (plantId === undefined) {
      assert.fail(`No ${role} plant was seeded`);
    }

    this.bedId = namedId(this, bedName);
    const cropId = random.uuid();
    await seedCropInCurrentBed(this, {
      _id: toMongoId(cropId),
      plantId: toMongoId(plantId),
      position: { x, y }
    });
    this.namedIds.set(cropName, cropId);
  }
);

const seedNamedCrop = async (
  world: AgroWorld,
  cropName: string,
  bedName: string,
  fields: Record<string, unknown> = {}
): Promise<string> => {
  world.bedId = namedId(world, bedName);
  const cropId = random.uuid();
  await seedCropInCurrentBed(world, { _id: toMongoId(cropId), ...fields });
  world.namedIds.set(cropName, cropId);
  return cropId;
};

Given(
  'a crop named {string} that is {word} grows in bed {string} at {int}, {int} sown on {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    growthStatus: string,
    bedName: string,
    x: number,
    y: number,
    sownAt: string
  ) {
    await seedNamedCrop(this, cropName, bedName, {
      growthStatus,
      position: { x, y },
      sownAt
    });
  }
);

Given(
  'a crop named {string} without position grows in bed {string}',
  async function (this: AgroWorld, cropName: string, bedName: string) {
    const cropId = await seedNamedCrop(this, cropName, bedName);
    await rawCollection('plant_instances').updateOne(
      { _id: toMongoId(cropId) },
      { $unset: { position: '' } }
    );
  }
);

Given(
  'a removed crop named {string} is in bed {string}',
  async function (this: AgroWorld, cropName: string, bedName: string) {
    await seedNamedCrop(this, cropName, bedName, {
      instanceStatus: 'removed',
      removedAt: new Date().toISOString()
    });
  }
);

Given(
  "another user's crop named {string} points at bed {string}",
  async function (this: AgroWorld, cropName: string, bedName: string) {
    await seedNamedCrop(this, cropName, bedName, {
      userId: toMongoId(random.uuid())
    });
  }
);

const sowingHoleNamed = (world: AgroWorld, name: string): string => {
  const holeId = world.namedIds.get(name) ?? random.uuid();
  world.namedIds.set(name, holeId);
  return holeId;
};

const seedSownCropAt = async (
  world: AgroWorld,
  cropName: string,
  bedName: string,
  position: { x: number; y: number },
  source: { seedLotId?: string; holeId?: string }
): Promise<void> => {
  await seedNamedCrop(world, cropName, bedName, {
    position,
    ...(source.seedLotId !== undefined && {
      seedLotId: toMongoId(source.seedLotId)
    }),
    ...(source.holeId !== undefined && { holeId: source.holeId })
  });
};

Given(
  'a crop named {string} grows in bed {string} at {int}, {int} from the seed lot in the sowing hole {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    bedName: string,
    x: number,
    y: number,
    hole: string
  ) {
    await seedSownCropAt(
      this,
      cropName,
      bedName,
      { x, y },
      {
        seedLotId: currentSeedLotId(this),
        holeId: sowingHoleNamed(this, hole)
      }
    );
  }
);

Given(
  'a crop named {string} grows in bed {string} at {int}, {int} from the seed lot',
  async function (
    this: AgroWorld,
    cropName: string,
    bedName: string,
    x: number,
    y: number
  ) {
    await seedSownCropAt(
      this,
      cropName,
      bedName,
      { x, y },
      {
        seedLotId: currentSeedLotId(this)
      }
    );
  }
);

Given(
  'a crop named {string} grows in bed {string} at {int}, {int} in the sowing hole {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    bedName: string,
    x: number,
    y: number,
    hole: string
  ) {
    await seedSownCropAt(
      this,
      cropName,
      bedName,
      { x, y },
      {
        holeId: sowingHoleNamed(this, hole)
      }
    );
  }
);

type VersionedDocument = { _id: Binary | string; version: number };

const versionedCollection = (name: string): Collection<VersionedDocument> =>
  suite().client.db().collection<VersionedDocument>(name);

// Each change bumps the version as the matching API write does.
const changeStored = async (
  collection: string,
  id: string,
  set: Record<string, unknown>
): Promise<void> => {
  const bump = { $inc: { version: 1 } };
  const result = await versionedCollection(collection).updateOne(
    { _id: toMongoId(id) },
    Object.keys(set).length > 0 ? { $set: set, ...bump } : bump
  );
  assert.strictEqual(result.matchedCount, 1, `Nothing stored with id ${id}`);
};

const changeCrop = async (
  world: AgroWorld,
  cropName: string,
  set: Record<string, unknown>
): Promise<void> => {
  await changeStored('plant_instances', namedId(world, cropName), set);
};

const changeBed = async (
  world: AgroWorld,
  bedName: string,
  set: Record<string, unknown>
): Promise<void> => {
  await changeStored('beds', namedId(world, bedName), set);
};

Given(
  'the crop {string} changes to {word}',
  async function (this: AgroWorld, cropName: string, growthStatus: string) {
    await changeCrop(this, cropName, { growthStatus });
  }
);

Given(
  'the crop {string} moves to {int}, {int}',
  async function (this: AgroWorld, cropName: string, x: number, y: number) {
    await changeCrop(this, cropName, { position: { x, y } });
  }
);

Given(
  'the crop {string} is removed',
  async function (this: AgroWorld, cropName: string) {
    await changeCrop(this, cropName, {
      instanceStatus: 'removed',
      removedAt: new Date().toISOString()
    });
  }
);

Given(
  'the crop {string} is transplanted to bed {string}',
  async function (this: AgroWorld, cropName: string, bedName: string) {
    await changeCrop(this, cropName, {
      bedId: toMongoId(namedId(this, bedName))
    });
  }
);

Given(
  'the crop {string} is corrected to the seed lot {string}',
  async function (this: AgroWorld, cropName: string, lotName: string) {
    const seedLotId = random.uuid();
    this.namedIds.set(lotName, seedLotId);
    await changeCrop(this, cropName, { seedLotId: toMongoId(seedLotId) });
  }
);

Given(
  'the crop {string} loses its seed lot',
  async function (this: AgroWorld, cropName: string) {
    const result = await versionedCollection('plant_instances').updateOne(
      { _id: toMongoId(namedId(this, cropName)) },
      { $unset: { seedLotId: '' }, $inc: { version: 1 } }
    );
    assert.strictEqual(result.matchedCount, 1, `Nothing stored: ${cropName}`);
  }
);

Given(
  'the bed {string} is renamed to {string}',
  async function (this: AgroWorld, bedName: string, name: string) {
    await changeBed(this, bedName, { name });
  }
);

Given(
  'the bed {string} is resized to {int} by {int}',
  async function (
    this: AgroWorld,
    bedName: string,
    width: number,
    height: number
  ) {
    await changeBed(this, bedName, { width, height });
  }
);

Given(
  'the bed {string} is retyped as {string}',
  async function (this: AgroWorld, bedName: string, bedType: string) {
    await changeBed(this, bedName, { bedType: assertBedType(bedType) });
  }
);

Given(
  'the greenhouse {string} is renamed to {string}',
  async function (this: AgroWorld, name: string, renamed: string) {
    await changeStored('greenhouses', namedId(this, name), { name: renamed });
  }
);

Given(
  'the greenhouse {string} is deleted',
  async function (this: AgroWorld, name: string) {
    await changeStored('greenhouses', namedId(this, name), {
      status: 'deleted',
      deletedAt: new Date()
    });
  }
);

Given(
  'the bed {string} is deleted',
  async function (this: AgroWorld, bedName: string) {
    await changeBed(this, bedName, { deleted: true, deletedAt: new Date() });
  }
);

Given(
  'the location {string} moves to a newer version',
  async function (this: AgroWorld, locationName: string) {
    await changeStored('locations', namedId(this, locationName), {});
  }
);

Given(
  'I hold the layout tag of location {string}',
  async function (this: AgroWorld, locationName: string) {
    const response: Response = await request(suite().httpServer)
      .get(`/api/v1/locations/${namedId(this, locationName)}/layout`)
      .set('Authorization', `Bearer ${tokenFor(this, 'user')}`)
      .expect(200);
    const tag = response.headers.etag;
    if (typeof tag !== 'string') {
      assert.fail('The layout carries no ETag');
    }

    this.heldLayoutTag = tag;
    this.ifNoneMatch = tag;
  }
);

const heldLayoutTag = (world: AgroWorld): string => {
  if (world.heldLayoutTag === undefined) {
    assert.fail('No layout tag is held');
  }
  return world.heldLayoutTag;
};

Given('I use the held layout tag as If-Match', function (this: AgroWorld) {
  this.ifMatch = heldLayoutTag(this);
});

type LayoutCropSummary = { id: string; [field: string]: unknown };
type LayoutBedSummary = {
  id: string;
  bedType?: string;
  crops?: LayoutCropSummary[];
};
type LayoutBody = {
  location: { version: number };
  placedBeds: LayoutBedSummary[];
  unplacedBeds: LayoutBedSummary[];
};

const layoutBody = async (world: AgroWorld): Promise<LayoutBody> =>
  (await currentResponse(world)).body as LayoutBody;

const listedBed = async (
  world: AgroWorld,
  bedName: string,
  list: 'placedBeds' | 'unplacedBeds'
): Promise<LayoutBedSummary> => {
  const bedId = namedId(world, bedName);
  const summary = (await layoutBody(world))[list].find(
    (bed) => bed.id === bedId
  );
  if (summary === undefined) {
    assert.fail(`Bed ${bedName} is not among the ${list}`);
  }
  return summary;
};

Then(
  'the layout should list the {word} bed {string} with type {string}',
  async function (
    this: AgroWorld,
    placement: string,
    bedName: string,
    bedType: string
  ) {
    const list = placement === 'placed' ? 'placedBeds' : 'unplacedBeds';

    assert.propertyVal(
      await listedBed(this, bedName, list),
      'bedType',
      bedType
    );
  }
);

Then(
  'the layout should list the placed bed {string} without a type',
  async function (this: AgroWorld, bedName: string) {
    assert.notProperty(await listedBed(this, bedName, 'placedBeds'), 'bedType');
  }
);

Then(
  'the layout should not list the bed {string}',
  async function (this: AgroWorld, bedName: string) {
    const bedId = namedId(this, bedName);
    const { placedBeds, unplacedBeds } = await layoutBody(this);

    assert.notInclude(
      [...placedBeds, ...unplacedBeds].map((bed) => bed.id),
      bedId
    );
  }
);

const namesToIds = (world: AgroWorld, names: string): string[] =>
  names
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '')
    .map((name) => namedId(world, name));

const placedBedCrops = async (
  world: AgroWorld,
  bedName: string
): Promise<LayoutCropSummary[]> => {
  const { crops } = await listedBed(world, bedName, 'placedBeds');
  if (crops === undefined) {
    assert.fail(`The placed bed ${bedName} carries no crop list`);
  }
  return crops;
};

Then(
  'the placed bed {string} should list the crops {string}',
  async function (this: AgroWorld, bedName: string, cropNames: string) {
    const crops = await placedBedCrops(this, bedName);

    assert.deepEqual(
      crops.map((crop) => crop.id),
      namesToIds(this, cropNames)
    );
  }
);

Then(
  'the placed bed {string} should list no crops',
  async function (this: AgroWorld, bedName: string) {
    assert.deepEqual(await placedBedCrops(this, bedName), []);
  }
);

Then(
  'the unplaced bed {string} should carry no crop list',
  async function (this: AgroWorld, bedName: string) {
    assert.notProperty(await listedBed(this, bedName, 'unplacedBeds'), 'crops');
  }
);

const listedCrop = async (
  world: AgroWorld,
  cropName: string
): Promise<LayoutCropSummary> => {
  const cropId = namedId(world, cropName);
  const crop = (await layoutBody(world)).placedBeds
    .flatMap((bed) => bed.crops ?? [])
    .find((listed) => listed.id === cropId);
  if (crop === undefined) {
    assert.fail(`The layout does not list the crop ${cropName}`);
  }
  return crop;
};

Then(
  'the layout crop {string} should hold exactly the fields {string}',
  async function (this: AgroWorld, cropName: string, fields: string) {
    assert.sameMembers(
      Object.keys(await listedCrop(this, cropName)),
      fields.split(',').map((field) => field.trim())
    );
  }
);

Then(
  'the layout crop {string} should come from the seeded lot',
  async function (this: AgroWorld, cropName: string) {
    assert.strictEqual(
      (await listedCrop(this, cropName)).seedLotId,
      currentSeedLotId(this)
    );
  }
);

Then(
  'the layout crop {string} should come from the seed lot {string}',
  async function (this: AgroWorld, cropName: string, lotName: string) {
    assert.strictEqual(
      (await listedCrop(this, cropName)).seedLotId,
      namedId(this, lotName)
    );
  }
);

Then(
  'the layout crop {string} should be in the sowing hole {string}',
  async function (this: AgroWorld, cropName: string, hole: string) {
    assert.strictEqual(
      (await listedCrop(this, cropName)).holeId,
      namedId(this, hole)
    );
  }
);

Then(
  'the layout crop {string} should have entered its bed on {string}',
  async function (this: AgroWorld, cropName: string, enteredAt: string) {
    assert.strictEqual((await listedCrop(this, cropName)).enteredAt, enteredAt);
  }
);

Then(
  'the layout should not carry a companion graph',
  async function (this: AgroWorld) {
    assert.notProperty(await layoutBody(this), 'companionGraph');
  }
);

Then(
  'the response ETag should differ from the held layout tag',
  async function (this: AgroWorld) {
    assert.notStrictEqual(
      (await currentResponse(this)).headers.etag,
      heldLayoutTag(this)
    );
  }
);

Then(
  'the response ETag should be the location version extended with a digest',
  async function (this: AgroWorld) {
    const response = await currentResponse(this);
    const { version } = (response.body as LayoutBody).location;

    assert.match(
      String(response.headers.etag),
      new RegExp(String.raw`^"${version}-[1-9]\d*"$`)
    );
  }
);

Then(
  'the bed {string} should be stored at {int}, {int}',
  async function (this: AgroWorld, bedName: string, x: number, y: number) {
    const bed = await rawCollection('beds').findOne({
      _id: toMongoId(namedId(this, bedName))
    });

    assert.deepEqual((bed as { position?: unknown } | null)?.position, {
      x,
      y
    });
  }
);
