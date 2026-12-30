import { type DataTable, Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';

import { PlantStatus } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantStatus.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  currentResponse,
  rawCollection,
  seedCropInCurrentBed,
  storedBed,
  type AgroWorld
} from './utils/index.js';

type StoredEnding = {
  instanceStatus?: string;
  removedAt?: string;
  endReason?: string;
  endedAt?: string;
  growthStatus?: string;
  plantId?: ReturnType<typeof toMongoId>;
};

type HistoryEntry = Record<string, unknown> & {
  plantInstanceId: string;
  bedId: string;
  enteredAt: string;
  endedAt?: string;
  endReason?: string;
};

const CYCLE_END_REASONS = ['harvested', 'dead'];

const named = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  if (id === undefined) {
    assert.fail(`Nothing named ${name} was seeded`);
  }
  return id;
};

const namesIn = (list: string): string[] =>
  list.split(',').map((name) => name.trim());

const removalInstantOn = (day: string): string => `${day}T18:00:00.000Z`;

const todayUtc = (): string => new Date().toISOString().slice(0, 10);

const currentCropId = (world: AgroWorld): string => {
  if (!world.cropId) {
    assert.fail('cropId not set');
  }
  return world.cropId;
};

const storedEnding = async (cropId: string): Promise<StoredEnding> => {
  const crop = await rawCollection('plant_instances').findOne({
    _id: toMongoId(cropId)
  });
  if (!crop) {
    assert.fail(`Crop ${cropId} not found`);
  }
  return crop as StoredEnding;
};

const assertRemovedWith = async (
  cropId: string,
  reason: string,
  endDay: string | undefined,
  growthStatus: string
): Promise<void> => {
  const crop = await storedEnding(cropId);

  assert.strictEqual(crop.instanceStatus, 'removed');
  assert.exists(crop.removedAt, 'the removal instant is not stored');
  assert.strictEqual(crop.endReason, reason);
  assert.strictEqual(crop.growthStatus, growthStatus);
  if (endDay === undefined) {
    assert.notProperty(crop, 'endedAt');
  } else {
    assert.strictEqual(crop.endedAt, endDay);
  }
};

const endCrop = async (
  world: AgroWorld,
  cropName: string,
  fields: Record<string, unknown>
): Promise<void> => {
  await rawCollection('plant_instances').updateOne(
    { _id: toMongoId(named(world, cropName)) },
    { $set: { instanceStatus: 'removed', ...fields } }
  );
};

Given(
  'the crop {string} was {word} on {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    reason: string,
    day: string
  ) {
    assert.include(CYCLE_END_REASONS, reason, `Unknown end reason ${reason}`);
    await endCrop(this, cropName, {
      removedAt: removalInstantOn(day),
      endReason: reason,
      endedAt: day,
      growthStatus: reason
    });
  }
);

Given(
  'the crop {string} was removed by mistake on {string}',
  async function (this: AgroWorld, cropName: string, day: string) {
    await endCrop(this, cropName, {
      removedAt: removalInstantOn(day),
      endReason: 'mistake'
    });
  }
);

const PRESENCE_END_REASONS = ['mistake', 'not_germinated', 'thinned'];

Given(
  'the crop {string} was removed as {word} on {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    reason: string,
    day: string
  ) {
    assert.include(PRESENCE_END_REASONS, reason, `Unknown reason ${reason}`);
    await endCrop(this, cropName, {
      removedAt: removalInstantOn(day),
      endReason: reason
    });
  }
);

Given(
  'the crop {string} was handed over on {string}',
  async function (this: AgroWorld, cropName: string, day: string) {
    await endCrop(this, cropName, {
      removedAt: removalInstantOn(day),
      endReason: 'handed_over',
      endedAt: day
    });
  }
);

Given(
  'the crop {string} was removed on {string} before end reasons existed',
  async function (this: AgroWorld, cropName: string, day: string) {
    await endCrop(this, cropName, { removedAt: removalInstantOn(day) });
  }
);

Given(
  'a crop {string} sown on {string} in bed {string} moved to the beds {string} on the days {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    sownAt: string,
    firstBedName: string,
    bedNames: string,
    days: string
  ) {
    const beds = await Promise.all(
      [firstBedName, ...namesIn(bedNames)].map((name) =>
        storedBed(named(this, name))
      )
    );
    const moveDays = namesIn(days);
    const transplants = moveDays.map((transplantedAt, index) => ({
      transplantedAt,
      fromBedId: beds[index]?._id,
      toBedId: beds[index + 1]?._id
    }));
    const cropId = random.uuid();

    this.bedId = named(this, namesIn(bedNames).at(-1) ?? firstBedName);
    await seedCropInCurrentBed(this, {
      _id: toMongoId(cropId),
      sownAt,
      growthStatus: 'growing',
      transplantedAt: moveDays.at(-1),
      transplants
    });
    this.namedIds.set(cropName, cropId);
  }
);

Given(
  'the crop {string} has no position',
  async function (this: AgroWorld, cropName: string) {
    await rawCollection('plant_instances').updateOne(
      { _id: toMongoId(named(this, cropName)) },
      { $unset: { position: '' } }
    );
  }
);

Given(
  'the plant of the crop {string} has been deleted',
  async function (this: AgroWorld, cropName: string) {
    const { plantId } = await storedEnding(named(this, cropName));
    if (plantId === undefined) {
      assert.fail(`Crop ${cropName} has no plant`);
    }

    await rawCollection('plants').updateOne(
      { _id: plantId },
      { $set: { status: PlantStatus.DELETED, deletedAt: new Date() } }
    );
  }
);

Then(
  'the crop should be removed with reason {string}, end day {string} and growth status {string}',
  async function (
    this: AgroWorld,
    reason: string,
    endDay: string,
    growthStatus: string
  ) {
    await assertRemovedWith(currentCropId(this), reason, endDay, growthStatus);
  }
);

Then(
  'the crop should be removed with reason {string}, end day today and growth status {string}',
  async function (this: AgroWorld, reason: string, growthStatus: string) {
    await assertRemovedWith(
      currentCropId(this),
      reason,
      todayUtc(),
      growthStatus
    );
  }
);

Then(
  'the crop should be removed with reason {string}, no end day and growth status {string}',
  async function (this: AgroWorld, reason: string, growthStatus: string) {
    await assertRemovedWith(
      currentCropId(this),
      reason,
      undefined,
      growthStatus
    );
  }
);

Then(
  'the stored crop {string} should be removed with reason {string}, end day {string} and growth status {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    reason: string,
    endDay: string,
    growthStatus: string
  ) {
    await assertRemovedWith(
      named(this, cropName),
      reason,
      endDay,
      growthStatus
    );
  }
);

Then(
  'the stored crop {string} should be removed with reason {string}, end day today and growth status {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    reason: string,
    growthStatus: string
  ) {
    await assertRemovedWith(
      named(this, cropName),
      reason,
      todayUtc(),
      growthStatus
    );
  }
);

Then(
  'the stored crop {string} should be removed with reason {string}, no end day and growth status {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    reason: string,
    growthStatus: string
  ) {
    await assertRemovedWith(
      named(this, cropName),
      reason,
      undefined,
      growthStatus
    );
  }
);

const historyEntries = async (world: AgroWorld): Promise<HistoryEntry[]> => {
  const body = (await currentResponse(world)).body as { data?: unknown };
  assert.isArray(body.data, 'the response holds no list of entries');
  return body.data as HistoryEntry[];
};

const nameOf = (world: AgroWorld, id: string): string =>
  [...world.namedIds.entries()].find(([, value]) => value === id)?.[0] ?? id;

Then(
  'the history should list the crops {string} in order',
  async function (this: AgroWorld, cropNames: string) {
    const listed = (await historyEntries(this)).map((entry) =>
      nameOf(this, entry.plantInstanceId)
    );

    assert.deepEqual(listed, cropNames === '' ? [] : namesIn(cropNames));
  }
);

Then(
  'the history should hold the stays:',
  async function (this: AgroWorld, table: DataTable) {
    const columns = ['crop', 'bed', 'enteredAt', 'endedAt', 'endReason'];
    const listed = (await historyEntries(this)).map((entry) => ({
      crop: nameOf(this, entry.plantInstanceId),
      bed: nameOf(this, entry.bedId),
      enteredAt: entry.enteredAt,
      endedAt: entry.endedAt ?? '',
      endReason: entry.endReason ?? ''
    }));
    const expected = table
      .hashes()
      .map((row) =>
        Object.fromEntries(columns.map((column) => [column, row[column] ?? '']))
      );

    assert.deepEqual(listed, expected);
  }
);

Then(
  'the history entry of {string} should hold {string} as {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    expected: string,
    field: string
  ) {
    const entry = (await historyEntries(this)).find(
      (item) => item.plantInstanceId === named(this, cropName)
    );
    if (entry === undefined) {
      assert.fail(`Crop ${cropName} is not in the history`);
    }

    assert.strictEqual(JSON.stringify(entry[field]), expected);
  }
);

Then(
  'the history entry of {string} should have no {string}',
  async function (this: AgroWorld, cropName: string, field: string) {
    const entry = (await historyEntries(this)).find(
      (item) => item.plantInstanceId === named(this, cropName)
    );
    if (entry === undefined) {
      assert.fail(`Crop ${cropName} is not in the history`);
    }

    assert.notProperty(entry, field);
  }
);

Then('the response should carry no ETag', async function (this: AgroWorld) {
  const response = await currentResponse(this);

  assert.notProperty(response.headers, 'etag');
});

Then(
  'the bed {string} should be stored at version {int} with its crops unchanged',
  async function (this: AgroWorld, bedName: string, version: number) {
    const bed = await storedBed(named(this, bedName));
    const ended = await rawCollection('plant_instances').countDocuments({
      bedId: bed._id,
      $or: [{ instanceStatus: 'removed' }, { endReason: { $exists: true } }]
    });

    assert.strictEqual(bed.version, version);
    assert.strictEqual(ended, 0);
  }
);
