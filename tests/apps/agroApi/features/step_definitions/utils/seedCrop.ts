import { assert } from 'chai';

import {
  fromMongoId,
  toMongoId
} from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../../Contexts/shared/fixtures/random.js';
import { rawCollection } from './database.js';
import type { AgroWorld } from './world.js';

export const DEFAULT_SOWN_AT = '2026-03-01';

export const seedCropInCurrentBed = async (
  world: AgroWorld,
  fields: Record<string, unknown>
): Promise<void> => {
  if (!world.bedId) {
    assert.fail('bedId not set');
  }

  const bed = await rawCollection('beds').findOne({
    _id: toMongoId(world.bedId)
  });
  if (!bed) {
    assert.fail(`Bed ${world.bedId} not found`);
  }

  const plantId = world.plantId ?? random.uuid();
  const document = {
    _id: toMongoId(random.uuid()),
    userId: bed.userId,
    bedId: toMongoId(world.bedId),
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
