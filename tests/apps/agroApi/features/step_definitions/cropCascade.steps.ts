import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import { MongoBedRepository } from '../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { bedPersistenceMapper } from '../../../../../src/Contexts/Agro/Beds/mappers/bedPersistenceMapper.js';
import { RemoveCropsOnBedDeletedConsumer } from '../../../../../src/Contexts/Agro/PlantInstances/application/consumers/RemoveCropsOnBedDeletedConsumer.js';
import { OrphanedCropSweeper } from '../../../../../src/Contexts/Agro/PlantInstances/application/services/OrphanedCropSweeper.js';
import { MongoOrphanedCropReader } from '../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoOrphanedCropReader.js';
import { MongoPlantInstanceRepository } from '../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import { plantInstancePersistenceMapper } from '../../../../../src/Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoProcessedEventsRepository } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import { MongoUnitOfWork } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoUnitOfWork.js';
import { buildLogger } from '../../../../../src/Contexts/shared/plugins/index.js';
import {
  rawCollection,
  readStagedEnvelopes,
  suite,
  type AgroWorld
} from './utils/index.js';

type StoredCrop = {
  instanceStatus: string;
  removedAt?: string;
  version: number;
  metadata: { updatedAt: unknown; updatedBy: string };
};

type StoredBed = {
  deletedAt?: string;
  metadata: { updatedBy: string };
};

const plantInstanceRepository = (): MongoPlantInstanceRepository =>
  new MongoPlantInstanceRepository({
    db: suite().client.db(),
    plantInstancePersistenceMapper
  });

const buildCropCascadeConsumer = (): RemoveCropsOnBedDeletedConsumer => {
  const db = suite().client.db();
  const logger = buildLogger('cucumberCropCascadeConsumer');

  return new RemoveCropsOnBedDeletedConsumer({
    processedEventsRepository: new MongoProcessedEventsRepository({ db }),
    bedRepository: new MongoBedRepository({ db, bedPersistenceMapper }),
    plantInstanceRepository: plantInstanceRepository(),
    unitOfWork: new MongoUnitOfWork({ DBClient: suite().client, logger }),
    logger
  });
};

const consumeStagedEvents = async (): Promise<void> => {
  const consumer = buildCropCascadeConsumer();

  for (const envelope of await readStagedEnvelopes()) {
    await consumer.handle(envelope); // NOSONAR: staged events are replayed in occurrence order, as the worker receives them
  }
};

const runReconciliationSweep = async (): Promise<void> => {
  const sweeper = new OrphanedCropSweeper({
    orphanedCropReader: new MongoOrphanedCropReader({
      db: suite().client.db()
    }),
    plantInstanceRepository: plantInstanceRepository(),
    logger: buildLogger('cucumberReconciliationSweep')
  });

  await sweeper.sweep();
};

const storedCrop = async (world: AgroWorld): Promise<StoredCrop> => {
  if (!world.cropId) {
    assert.fail('cropId not set');
  }

  const crop = await rawCollection('plant_instances').findOne({
    _id: toMongoId(world.cropId)
  });
  if (!crop) {
    assert.fail(`Crop ${world.cropId} not found`);
  }

  return crop as unknown as StoredCrop;
};

When('the crop cascade consumer processes staged events', consumeStagedEvents);

When(
  'the crop cascade consumer processes staged events again',
  consumeStagedEvents
);

Given('the reconciliation sweep has run', runReconciliationSweep);

When('the reconciliation sweep runs', runReconciliationSweep);

Then('the crop should still be active', async function (this: AgroWorld) {
  const crop = await storedCrop(this);

  assert.strictEqual(crop.instanceStatus, 'active');
  assert.notProperty(crop, 'removedAt');
});

Then(
  'the crop should be at version {int}',
  async function (this: AgroWorld, version: number) {
    const crop = await storedCrop(this);

    assert.strictEqual(crop.version, version);
  }
);

Then(
  'the bed crops should be retired by the bed deleter at the deletion instant',
  async function (this: AgroWorld) {
    if (!this.bedId) {
      assert.fail('bedId not set');
    }

    const bed = (await rawCollection('beds').findOne({
      _id: toMongoId(this.bedId)
    })) as StoredBed | null;
    assert.isString(bed?.deletedAt, 'the bed is not soft-deleted');

    const crops = (await rawCollection('plant_instances')
      .find({ bedId: toMongoId(this.bedId) })
      .toArray()) as unknown as StoredCrop[];
    assert.isNotEmpty(crops, 'the bed has no crops');

    for (const crop of crops) {
      assert.strictEqual(crop.instanceStatus, 'removed');
      assert.strictEqual(crop.removedAt, bed?.deletedAt);
      assert.strictEqual(crop.metadata.updatedAt, bed?.deletedAt);
      assert.strictEqual(crop.metadata.updatedBy, bed?.metadata.updatedBy);
    }
  }
);
