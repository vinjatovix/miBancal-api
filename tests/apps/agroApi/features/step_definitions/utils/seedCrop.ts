import { assert } from 'chai';

import {
  fromMongoId,
  toMongoId
} from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../../Contexts/shared/fixtures/random.js';
import { rawCollection } from './database.js';
import type { AgroWorld } from './world.js';

export const DEFAULT_SOWN_AT = '2026-03-01';

export type StoredBed = Record<string, unknown>;

export const storedBed = async (bedId: string): Promise<StoredBed> => {
  const bed = await rawCollection('beds').findOne({ _id: toMongoId(bedId) });
  if (!bed) {
    assert.fail(`Bed ${bedId} not found`);
  }

  return bed;
};

const currentBed = async (world: AgroWorld): Promise<StoredBed> => {
  if (!world.bedId) {
    assert.fail('bedId not set');
  }

  return storedBed(world.bedId);
};

/** A bed the scenario never names, standing for an earlier home of a crop. */
const unseenBed = (): StoredBed => ({
  _id: toMongoId(random.uuid()),
  locationId: toMongoId(random.uuid())
});

/** One history entry, with ids stored as the crop repository stores them. */
const moveRecord = (
  from: StoredBed,
  to: StoredBed,
  transplantedAt: string
): Record<string, unknown> => ({
  transplantedAt,
  fromBedId: from._id,
  ...(from.locationId !== undefined && { fromLocationId: from.locationId }),
  toBedId: to._id,
  ...(to.locationId !== undefined && { toLocationId: to.locationId })
});

/** Stored history fields for moves on `days` through unseen beds into `bed`. */
export const historyInto = (
  bed: StoredBed,
  days: readonly string[]
): Record<string, unknown> => {
  const stops = [...days.map(() => unseenBed()).slice(0, -1), bed];
  let from = unseenBed();
  const transplants = days.map((day, index) => {
    const to = stops[index] ?? bed;
    const record = moveRecord(from, to, day);
    from = to;
    return record;
  });

  return { transplantedAt: days.at(-1), transplants };
};

export const seedTransplantedCropInCurrentBed = async (
  world: AgroWorld,
  days: readonly string[],
  fields: Record<string, unknown>
): Promise<void> => {
  const bed = await currentBed(world);

  await seedCropInCurrentBed(world, {
    ...historyInto(bed, days),
    ...fields
  });
};

export const seedCropInCurrentBed = async (
  world: AgroWorld,
  fields: Record<string, unknown>
): Promise<void> => {
  const bed = await currentBed(world);

  const plantId = world.plantId ?? random.uuid();
  const document = {
    _id: toMongoId(random.uuid()),
    userId: bed.userId,
    bedId: bed._id,
    plantId: toMongoId(plantId),
    position: { x: 30, y: 30 },
    growthStatus: 'planted',
    instanceStatus: 'active',
    sownAt: DEFAULT_SOWN_AT,
    metadata: {
      createdAt: new Date(),
      createdBy: 'test-user',
      updatedAt: new Date(),
      updatedBy: 'test-user'
    },
    version: 0,
    ...fields
  };

  await rawCollection('plant_instances').insertOne(document);

  world.cropId = fromMongoId(document._id);
};
