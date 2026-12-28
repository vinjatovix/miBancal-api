import { type DataTable, Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';

import { createPlantId } from '../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type { SeedLotProps } from '../../../../../src/Contexts/Agro/SeedLots/domain/entities/types/index.js';
import { seedLotPersistenceMapper } from '../../../../../src/Contexts/Agro/SeedLots/mappers/seedLotPersistenceMapper.js';
import { createUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { SeedLotFactory } from '../../../../Contexts/Agro/SeedLots/domain/mothers/SeedLotFactory.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  currentResponse,
  rawCollection,
  seedCropInCurrentBed,
  storedBed,
  type StoredBed,
  suite,
  type AgroWorld,
  type SuiteRole
} from './utils/index.js';

const SEED_LOT_ID_KEY = 'seedLotId';

const seedLots = () => rawCollection('seed_lots');

const plantOf = (world: AgroWorld, plantName?: string): string => {
  const plantId =
    plantName === undefined ? world.plantId : world.namedIds.get(plantName);

  return plantId ?? random.uuid();
};

/** Writes a lot straight to storage, never through the API. */
const seedLotFor = async (
  world: AgroWorld,
  role: SuiteRole,
  overrides: Partial<SeedLotProps> = {},
  plantName?: string
): Promise<string> => {
  const seedLot = SeedLotFactory.create({
    userId: createUserId(suite().ids[role]),
    plantId: createPlantId(plantOf(world, plantName)),
    ...overrides
  });

  await seedLots().insertOne(seedLotPersistenceMapper.toMongoDocument(seedLot));
  world.namedIds.set(SEED_LOT_ID_KEY, seedLot.id);

  return seedLot.id;
};

export const currentSeedLotId = (world: AgroWorld): string => {
  const id = world.namedIds.get(SEED_LOT_ID_KEY);
  assert.exists(id, 'No seed lot seeded in this scenario');

  return id;
};

Given(
  'a seed lot exists for the current user',
  async function (this: AgroWorld) {
    await seedLotFor(this, 'user');
  }
);

Given(
  'a seed lot of plant {string} exists for the current user',
  async function (this: AgroWorld, plantName: string) {
    await seedLotFor(this, 'user', {}, plantName);
  }
);

Given(
  'a complete seed lot exists for the current user',
  async function (this: AgroWorld) {
    await seedLotFor(this, 'user', SeedLotFactory.completeDetails());
  }
);

Given(
  'a soft-deleted seed lot exists for the current user',
  async function (this: AgroWorld) {
    await seedLotFor(this, 'user', {
      status: 'deleted',
      deletedAt: new Date()
    });
  }
);

Given('a seed lot exists for another user', async function (this: AgroWorld) {
  await seedLotFor(this, 'anotherUser');
});

Then(
  'the stored seed lot should have status {string}',
  async function (this: AgroWorld, status: string) {
    const id = currentSeedLotId(this);
    const document = await seedLots().findOne({ _id: toMongoId(id) });

    assert.exists(document, `Seed lot ${id} is not stored`);
    assert.equal(document.status, status);
    assert.equal(fromMongoId(document._id), id);
  }
);

Then(
  'no seed lot should be stored with id {string}',
  async function (id: string) {
    const document = await seedLots().findOne({ _id: toMongoId(id) });

    assert.isNull(document, `Seed lot ${id} should not be stored`);
  }
);

const storedCrop = async (
  world: AgroWorld
): Promise<Record<string, unknown>> => {
  assert.exists(world.cropId, 'cropId not set');
  const crop = await rawCollection('plant_instances').findOne({
    _id: toMongoId(world.cropId)
  });
  assert.exists(crop, `Crop ${world.cropId} not found`);

  return crop;
};

Given(
  'a crop sown from the seed lot exists in the bed',
  async function (this: AgroWorld) {
    await seedCropInCurrentBed(this, {
      seedLotId: toMongoId(currentSeedLotId(this)),
      holeId: random.uuid()
    });
  }
);

Then(
  'the stored crop should come from the seed lot',
  async function (this: AgroWorld) {
    const crop = await storedCrop(this);

    assert.exists(crop.seedLotId, 'the crop holds no seed lot');
    assert.strictEqual(
      fromMongoId(crop.seedLotId as Parameters<typeof fromMongoId>[0]),
      currentSeedLotId(this)
    );
  }
);

Then(
  'the stored crop should hold no {string}',
  async function (this: AgroWorld, field: string) {
    assert.notProperty(await storedCrop(this), field);
  }
);

Then(
  'the {int} stored crops sown from the seed lot should share {int} holes',
  async function (this: AgroWorld, crops: number, holes: number) {
    const sown = await rawCollection('plant_instances')
      .find({ seedLotId: toMongoId(currentSeedLotId(this)) })
      .toArray();

    assert.lengthOf(sown, crops);
    assert.strictEqual(new Set(sown.map((crop) => crop.holeId)).size, holes);
  }
);

type SownCropRow = {
  bed?: string;
  sownAt?: string;
  hole?: string;
  germinatedAt?: string;
  growthStatus?: string;
  removed?: string;
  transplantedTo?: string;
  bought?: string;
};

const PLANTED_OUT_ON = '2026-04-15';
const REMOVED_ON = '2026-05-01';
const CYCLE_END_REASONS = new Set(['harvested', 'dead']);
const DATED_END_REASONS = new Set([...CYCLE_END_REASONS, 'handed_over']);

const bedOf = async (world: AgroWorld, name?: string): Promise<StoredBed> => {
  const bedId = name ? world.namedIds.get(name) : world.bedId;
  assert.exists(bedId, `No bed named ${name ?? '(current)'} was seeded`);

  return storedBed(bedId);
};

const removalFields = (reason?: string): Record<string, unknown> =>
  reason
    ? {
        instanceStatus: 'removed',
        removedAt: `${REMOVED_ON}T18:00:00.000Z`,
        endReason: reason,
        ...(DATED_END_REASONS.has(reason) && { endedAt: REMOVED_ON }),
        ...(CYCLE_END_REASONS.has(reason) && { growthStatus: reason })
      }
    : {};

const plantedOutFields = async (
  world: AgroWorld,
  sowingBed: StoredBed,
  targetName?: string
): Promise<Record<string, unknown>> => {
  if (!targetName) return { bedId: sowingBed._id };
  const target = await bedOf(world, targetName);

  return {
    bedId: target._id,
    transplantedAt: PLANTED_OUT_ON,
    transplants: [
      {
        transplantedAt: PLANTED_OUT_ON,
        fromBedId: sowingBed._id,
        fromLocationId: sowingBed.locationId,
        toBedId: target._id,
        toLocationId: target.locationId
      }
    ]
  };
};

/** Writes one crop of the lot straight to storage, as the table row says. */
const seedSownCrop = async (
  world: AgroWorld,
  row: SownCropRow
): Promise<void> => {
  const sowingBed = await bedOf(world, row.bed);

  await rawCollection('plant_instances').insertOne({
    _id: toMongoId(random.uuid()),
    userId: toMongoId(suite().ids.user),
    plantId: toMongoId(plantOf(world)),
    growthStatus: row.growthStatus || 'seeded',
    instanceStatus: 'active',
    sownAt: row.sownAt || '2026-03-01',
    seedLotId: toMongoId(currentSeedLotId(world)),
    ...(row.hole && { holeId: row.hole }),
    ...(row.germinatedAt && { germinatedAt: row.germinatedAt }),
    ...(row.bought === 'yes' && {
      boughtSeedling: { plantedAt: row.sownAt || '2026-03-01' }
    }),
    ...(await plantedOutFields(world, sowingBed, row.transplantedTo)),
    ...removalFields(row.removed),
    metadata: {
      createdAt: new Date(),
      createdBy: 'test-user',
      updatedAt: new Date(),
      updatedBy: 'test-user'
    },
    version: 0
  });
};

Given(
  'crops sown from the seed lot exist:',
  async function (this: AgroWorld, table: DataTable) {
    await Promise.all(
      (table.hashes() as SownCropRow[]).map((row) => seedSownCrop(this, row))
    );
  }
);

Then(
  'the germination ratio should list {int} batches',
  async function (this: AgroWorld, count: number) {
    const response = await currentResponse(this);
    const { batches } = response.body as { batches: unknown[] };

    assert.lengthOf(batches, count);
  }
);
