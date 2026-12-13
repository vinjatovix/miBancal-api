import { DataTable, Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import { formatVersionETag } from '../../../../../src/apps/agroApi/shared/versionTags.js';
import { assertBedEnvironment } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import { type BedShape } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedShape.js';
import { assertBedType } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import type { GetLocationLayout } from '../../../../../src/Contexts/Agro/Locations/application/useCases/GetLocationLayout.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { BedSeeder } from '../shared/seeders/index.js';
import { currentSeedLotId } from './seedLots.steps.js';
import {
  assertDocumentUnchanged,
  currentResponse,
  prepareRequest,
  rawCollection,
  recordDocument,
  softDeleteDocument,
  storedBed,
  suite,
  tokenFor,
  type AgroWorld
} from './utils/index.js';

const namedId = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  if (id === undefined) {
    assert.fail(`Nothing named ${name} was seeded`);
  }
  return id;
};

type BedRow = Record<
  'width' | 'height' | 'depth' | 'shape' | 'type' | 'environment',
  string
>;
type PlacedBedRow = BedRow & Record<'rotation' | 'x' | 'y', string>;

const firstRow = <Row>(dataTable: DataTable): Row => {
  const [row] = dataTable.hashes() as Row[];
  assert.exists(row, 'The bed table has no row');
  return row;
};

const seedBed = async (
  world: AgroWorld,
  name: string,
  locationId: string,
  row: BedRow
): Promise<string> => {
  const shape: BedShape =
    row.shape === 'circle' ? { kind: 'circle' } : { kind: 'rectangle' };

  const bed = await BedSeeder(
    suite().httpServer,
    tokenFor(world, 'user')
  ).createOne({
    name,
    locationId,
    width: Number(row.width),
    height: Number(row.height),
    depth: Number(row.depth),
    shape,
    bedType: assertBedType(row.type),
    environment: assertBedEnvironment(row.environment)
  });

  world.namedIds.set(name, bed.id);
  world.bedId = bed.id;
  return bed.id;
};

Given(
  'a placed bed named {string} exists in location {string} with:',
  async function (
    this: AgroWorld,
    name: string,
    locationName: string,
    dataTable: DataTable
  ) {
    const row = firstRow<PlacedBedRow>(dataTable);
    const locationId = namedId(this, locationName);
    const bedId = await seedBed(this, name, locationId, row);

    const location = (await rawCollection('locations').findOne({
      _id: toMongoId(locationId)
    })) as unknown as { northAngle?: number } | null;
    const northAngle =
      typeof location?.northAngle === 'number' ? location.northAngle : 0;

    const rotation = row.shape === 'circle' ? 0 : Number(row.rotation);

    await rawCollection('beds').updateOne(
      { _id: toMongoId(bedId) },
      {
        $set: {
          position: { x: Number(row.x), y: Number(row.y) },
          rotation,
          netOrientation: (northAngle + rotation) % 360
        }
      }
    );
  }
);

Given(
  'an unplaced bed named {string} exists in location {string} with:',
  async function (
    this: AgroWorld,
    name: string,
    locationName: string,
    dataTable: DataTable
  ) {
    const locationId = namedId(this, locationName);
    await seedBed(this, name, locationId, firstRow<BedRow>(dataTable));
  }
);

Given(
  'active beds named {string} exist for the user in location {string}',
  async function (this: AgroWorld, namesCsv: string, locationName: string) {
    const locationId = namedId(this, locationName);
    const names = namesCsv.split(',').map((s) => s.trim());
    const seeder = BedSeeder(suite().httpServer, tokenFor(this, 'user'));

    await Promise.all(
      names.map(async (name) => {
        const bed = await seeder.createOne({ name, locationId });
        this.namedIds.set(name, bed.id);
      })
    );
  }
);

Given(
  'an active crop of plant {string} grows in bed {string} at {int}, {int}',
  async function (
    this: AgroWorld,
    plantName: string,
    bedName: string,
    x: number,
    y: number
  ) {
    const bedId = namedId(this, bedName);
    const plantId = this.namedIds.get(plantName) ?? random.uuid();
    const bed = await rawCollection('beds').findOne({ _id: toMongoId(bedId) });
    assert.exists(bed, `Bed ${bedName} not found`);

    await rawCollection('plant_instances').insertOne({
      _id: toMongoId(random.uuid()),
      userId: bed.userId,
      bedId: toMongoId(bedId),
      plantId: toMongoId(plantId),
      position: { x, y },
      growthStatus: 'planted',
      instanceStatus: 'active',
      sownAt: '2026-03-01',
      variety: 'Old Variety',
      notes: 'Some notes',
      metadata: {
        createdAt: new Date(),
        createdBy: 'test-user',
        updatedAt: new Date(),
        updatedBy: 'test-user'
      },
      version: 0
    });
  }
);

Given(
  'a removed crop of plant {string} was in bed {string} at {int}, {int}',
  async function (
    this: AgroWorld,
    plantName: string,
    bedName: string,
    x: number,
    y: number
  ) {
    const bedId = namedId(this, bedName);
    const plantId = this.namedIds.get(plantName) ?? random.uuid();
    const bed = await rawCollection('beds').findOne({ _id: toMongoId(bedId) });
    assert.exists(bed, `Bed ${bedName} not found`);

    await rawCollection('plant_instances').insertOne({
      _id: toMongoId(random.uuid()),
      userId: bed.userId,
      bedId: toMongoId(bedId),
      plantId: toMongoId(plantId),
      position: { x, y },
      growthStatus: 'harvested',
      instanceStatus: 'removed',
      sownAt: '2026-03-01',
      endReason: 'harvested',
      removedAt: new Date(),
      metadata: {
        createdAt: new Date(),
        createdBy: 'test-user',
        updatedAt: new Date(),
        updatedBy: 'test-user'
      },
      version: 0
    });
  }
);

Given(
  'a reminder exists for bed {string}',
  async function (this: AgroWorld, bedName: string) {
    const bedId = namedId(this, bedName);
    const bed = await rawCollection('beds').findOne({ _id: toMongoId(bedId) });
    assert.exists(bed, `Bed ${bedName} not found`);

    await rawCollection('reminders').insertOne({
      _id: toMongoId(random.uuid()),
      userId: bed.userId,
      bedId: toMongoId(bedId),
      action: 'water',
      dueAt: new Date(),
      status: 'pending',
      metadata: {
        createdAt: new Date(),
        createdBy: 'test-user',
        updatedAt: new Date(),
        updatedBy: 'test-user'
      },
      version: 0
    });
  }
);

When(
  'I send a POST user request to copy the bed {string} with body',
  function (this: AgroWorld, bedName: string, body: string) {
    const id = namedId(this, bedName);
    prepareRequest(this, {
      method: 'POST',
      route: `/api/v1/beds/${id}/copies`,
      role: 'user',
      body
    });
  }
);

Then(
  'the response should contain {int} copies',
  async function (this: AgroWorld, expectedCount: number) {
    const response = await currentResponse(this);
    assert.isArray(response.body);
    assert.lengthOf(response.body, expectedCount);
  }
);

Then(
  'the copies should be:',
  async function (this: AgroWorld, dataTable: DataTable) {
    const response = await currentResponse(this);
    const copies = response.body as Array<{
      name: string;
      width: number;
      height: number;
      depth: number;
      shape: { kind: string };
      rotation: number;
      position: { x: number; y: number };
    }>;

    assert.deepStrictEqual(
      copies.map((copy) => ({
        name: copy.name,
        width: copy.width,
        height: copy.height,
        depth: copy.depth,
        shape: copy.shape.kind,
        rotation: copy.rotation,
        position: copy.position
      })),
      dataTable.hashes().map(({ x, y, ...row }) => ({
        name: row.name,
        width: Number(row.width),
        height: Number(row.height),
        depth: Number(row.depth),
        shape: row.shape,
        rotation: Number(row.rotation),
        position: { x: Number(x), y: Number(y) }
      }))
    );
  }
);

Then(
  'the copy {int} should have netOrientation {int}',
  async function (
    this: AgroWorld,
    oneBasedIndex: number,
    netOrientation: number
  ) {
    const response = await currentResponse(this);
    const copies = response.body as Array<{ netOrientation: number }>;
    const copy = copies[oneBasedIndex - 1];

    assert.exists(copy, `No copy found at index ${oneBasedIndex}`);
    assert.strictEqual(copy.netOrientation, netOrientation);
  }
);

Then(
  'the copy {int} should list {int} crop ids',
  async function (this: AgroWorld, oneBasedIndex: number, count: number) {
    const response = await currentResponse(this);
    const copies = response.body as Array<{ plantInstances: string[] }>;
    const copy = copies[oneBasedIndex - 1];
    assert.exists(copy, `No copy found at index ${oneBasedIndex}`);
    assert.isArray(copy.plantInstances);
    assert.lengthOf(copy.plantInstances, count);
  }
);

Then(
  'all crops of the copies should be sown on {string} with growth status {string} and no optional fields',
  async function (
    this: AgroWorld,
    expectedSownAt: string,
    expectedStatus: string
  ) {
    const response = await currentResponse(this);
    const copies = response.body as Array<{ plantInstances: string[] }>;
    const allCropIds = copies.flatMap((c) => c.plantInstances);
    assert.isAbove(allCropIds.length, 0, 'No crops found in response');

    const mongoCropIds = allCropIds.map((id) => toMongoId(id));
    const storedCrops = await rawCollection('plant_instances')
      .find({ _id: { $in: mongoCropIds } })
      .toArray();

    assert.lengthOf(storedCrops, allCropIds.length);

    for (const crop of storedCrops) {
      assert.strictEqual(crop.sownAt, expectedSownAt);
      assert.strictEqual(crop.growthStatus, expectedStatus);
      assert.strictEqual(crop.instanceStatus, 'active');
      assert.isUndefined(crop.variety);
      assert.isUndefined(crop.notes);
      assert.isUndefined(crop.seedLotId);
      assert.isUndefined(crop.holeId);
      assert.isUndefined(crop.boughtSeedling);
      assert.isUndefined(crop.germinatedAt);
      assert.isUndefined(crop.transplantedAt);
      assert.isUndefined(crop.endReason);
      assert.isUndefined(crop.endedAt);
      assert.isUndefined(crop.removedAt);
      if (crop.transplants !== undefined) {
        assert.deepStrictEqual(crop.transplants, []);
      }
    }
  }
);

const storedCropsOfCopy = async (world: AgroWorld, oneBasedIndex: number) => {
  const response = await currentResponse(world);
  const copies = response.body as Array<{ plantInstances: string[] }>;
  const copy = copies[oneBasedIndex - 1];
  assert.exists(copy, `No copy found at index ${oneBasedIndex}`);

  return rawCollection('plant_instances')
    .find({ _id: { $in: copy.plantInstances.map((id) => toMongoId(id)) } })
    .toArray();
};

const assertNewHoles = async (
  crops: Array<Record<string, unknown>>,
  holes: number
): Promise<void> => {
  for (const crop of crops) {
    assert.exists(crop.holeId, 'a crop of the copy holds no sowing hole');
  }
  const holeIds = new Set(crops.map((crop) => crop.holeId));
  assert.lengthOf([...holeIds], holes);

  const reused = await rawCollection('plant_instances').countDocuments({
    _id: {
      $nin: crops.map((crop) => crop._id as ReturnType<typeof toMongoId>)
    },
    holeId: { $in: [...holeIds] }
  });
  assert.strictEqual(reused, 0, 'A sowing hole of the copy is not new');
};

Then(
  'the crops of copy {int} should come from the seed lot in {int} new holes',
  async function (this: AgroWorld, oneBasedIndex: number, holes: number) {
    const crops = await storedCropsOfCopy(this, oneBasedIndex);

    for (const crop of crops) {
      assert.exists(crop.seedLotId, 'the crop holds no seed lot');
      assert.strictEqual(
        fromMongoId(crop.seedLotId as Parameters<typeof fromMongoId>[0]),
        currentSeedLotId(this)
      );
    }
    await assertNewHoles(crops, holes);
  }
);

Then(
  'the crops of copy {int} should have no seed lot and share {int} new holes',
  async function (this: AgroWorld, oneBasedIndex: number, holes: number) {
    const crops = await storedCropsOfCopy(this, oneBasedIndex);

    for (const crop of crops) {
      assert.notProperty(crop, 'seedLotId');
    }
    await assertNewHoles(crops, holes);
  }
);

Then(
  'no reminders should exist for the copies',
  async function (this: AgroWorld) {
    const response = await currentResponse(this);
    const copies = response.body as Array<{ id: string }>;
    const copyIds = copies.map((c) => toMongoId(c.id));

    const reminderCount = await rawCollection('reminders').countDocuments({
      bedId: { $in: copyIds }
    });

    assert.strictEqual(reminderCount, 0);
  }
);

Given(
  'the location {string} is recorded',
  async function (this: AgroWorld, locationName: string) {
    const locationId = namedId(this, locationName);
    await recordDocument(this, 'locations', locationId);
  }
);

Then(
  'the location {string} should be unchanged',
  async function (this: AgroWorld, locationName: string) {
    const locationId = namedId(this, locationName);
    await assertDocumentUnchanged(this, 'locations', locationId);
  }
);

Then(
  'no bed should exist with id {string}',
  async function (this: AgroWorld, id: string) {
    const count = await rawCollection('beds').countDocuments({
      _id: toMongoId(id)
    });
    assert.strictEqual(count, 0, `Bed with id ${id} should not exist`);
  }
);

Then(
  'no crops should exist in bed {string}',
  async function (this: AgroWorld, id: string) {
    const count = await rawCollection('plant_instances').countDocuments({
      bedId: toMongoId(id)
    });
    assert.strictEqual(count, 0, `Crops for bed ${id} should not exist`);
  }
);

Then(
  'each copy should have crops at positions {int}, {int} and {int}, {int} and {int}, {int}',
  async function (
    this: AgroWorld,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number
  ) {
    const response = await currentResponse(this);
    const copies = response.body as Array<{ plantInstances: string[] }>;
    const expectedPositions = [
      { x: x1, y: y1 },
      { x: x2, y: y2 },
      { x: x3, y: y3 }
    ];

    await Promise.all(
      copies.map(async (copy, idx) => {
        const mongoCropIds = copy.plantInstances.map((id) => toMongoId(id));
        const storedCrops = (await rawCollection('plant_instances')
          .find({ _id: { $in: mongoCropIds } })
          .toArray()) as Array<{ position?: { x: number; y: number } }>;

        const actualPositions = storedCrops
          .map((c) => c.position)
          .filter((p): p is { x: number; y: number } => p !== undefined)
          .sort((a, b) => a.x - b.x || a.y - b.y);

        assert.deepStrictEqual(
          actualPositions,
          expectedPositions,
          `Copy ${idx} crops do not match expected positions`
        );
      })
    );
  }
);

Then(
  'the stored version of location {string} should be {int} higher than the held layout tag',
  async function (this: AgroWorld, locationName: string, delta: number) {
    const heldTag = this.heldLayoutTag;
    assert.exists(heldTag, 'No layout tag was held');
    const match = /^"(\d+)/.exec(heldTag);
    const initialVersion = match ? Number(match[1]) : 0;

    const locationId = namedId(this, locationName);
    const location = await rawCollection('locations').findOne({
      _id: toMongoId(locationId)
    });
    assert.exists(location, `Location ${locationName} not found`);
    const currentVersion = (location as { version?: number }).version ?? 0;

    assert.strictEqual(currentVersion, initialVersion + delta);
  }
);

Then(
  'the response ETag should match the calculated layout tag of location {string}',
  async function (this: AgroWorld, locationName: string) {
    const locationId = namedId(this, locationName);
    const getLocationLayout =
      suite().container.resolve<GetLocationLayout>('getLocationLayout');
    const bed = await storedBed(this.bedId ?? '');
    const userIdStr = fromMongoId(bed.userId);

    const { layout, digest } = await getLocationLayout.execute(
      locationId,
      userIdStr
    );
    const expectedTag = formatVersionETag(layout.location.version, digest);

    const response = await currentResponse(this);
    assert.strictEqual(response.headers.etag, expectedTag);
  }
);

Given(
  'a bed named {string} exists for another user',
  async function (this: AgroWorld, name: string) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'anotherUser')
    ).createOne({ name });

    this.namedIds.set(name, bed.id);
  }
);

Given(
  'a soft-deleted bed named {string} exists for the user',
  async function (this: AgroWorld, name: string) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'user')
    ).createOne({ name });

    await softDeleteDocument('beds', bed.id, {
      deleted: true,
      deletedAt: new Date().toISOString()
    });
    this.namedIds.set(name, bed.id);
  }
);

Given(
  'a soft-deleted bed with id {string} exists for the user',
  async function (this: AgroWorld, id: string) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'user')
    ).createOne({ id });

    await softDeleteDocument('beds', bed.id, {
      deleted: true,
      deletedAt: new Date().toISOString()
    });
  }
);

Given(
  'a bed with id {string} exists for another user',
  async function (this: AgroWorld, id: string) {
    await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'anotherUser')
    ).createOne({ id });
  }
);

Given(
  'the location of bed {string} is soft-deleted',
  async function (this: AgroWorld, bedName: string) {
    const bedId = namedId(this, bedName);
    const bed = await rawCollection('beds').findOne({ _id: toMongoId(bedId) });
    assert.exists(bed, `Bed ${bedName} not found`);

    await rawCollection('locations').updateOne(
      { _id: toMongoId(fromMongoId(bed.locationId)) },
      { $set: { status: 'deleted', deletedAt: new Date().toISOString() } }
    );
  }
);

Given(
  'the bed {string} has {int} active crops',
  async function (this: AgroWorld, bedName: string, count: number) {
    const bedId = namedId(this, bedName);
    const bed = await rawCollection('beds').findOne({ _id: toMongoId(bedId) });
    assert.exists(bed, `Bed ${bedName} not found`);

    const crops = Array.from({ length: count }, (_, i) => ({
      _id: toMongoId(random.uuid()),
      userId: bed.userId,
      bedId: toMongoId(bedId),
      plantId: toMongoId(random.uuid()),
      position: { x: (i % 10) * 10, y: Math.floor(i / 10) * 10 },
      growthStatus: 'planted',
      instanceStatus: 'active',
      sownAt: '2026-03-01',
      metadata: {
        createdAt: new Date(),
        createdBy: 'test-user',
        updatedAt: new Date(),
        updatedBy: 'test-user'
      },
      version: 0
    }));

    await rawCollection('plant_instances').insertMany(crops);
  }
);

Then(
  'each copy should list {int} crop ids',
  async function (this: AgroWorld, expectedCount: number) {
    const response = await currentResponse(this);
    const copies = response.body as Array<{ plantInstances: string[] }>;
    for (const [idx, copy] of copies.entries()) {
      assert.isArray(
        copy.plantInstances,
        `Copy ${idx} plantInstances is not an array`
      );
      assert.lengthOf(
        copy.plantInstances,
        expectedCount,
        `Copy ${idx} expected ${expectedCount} crops`
      );
    }
  }
);
