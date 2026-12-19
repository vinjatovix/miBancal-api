import { Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';
import type { Document } from 'mongodb';

import type { CultivationLogEntryRepository } from '../../../../../src/Contexts/Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { CultivationLogEntryMother } from '../../../../Contexts/Agro/CultivationLogs/domain/mothers/CultivationLogEntryMother.js';
import {
  rawCollection,
  storedBed,
  suite,
  type AgroWorld
} from './utils/index.js';

const seededEntries = new WeakMap<AgroWorld, Document[]>();

const named = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  assert.exists(id, `Nothing named ${name} was seeded`);

  return id;
};

const storedEntries = (): Promise<Document[]> =>
  rawCollection('cultivation_log_entries').find().sort({ _id: 1 }).toArray();

Given(
  'the cultivation log holds entries about the bed {string} and about the crop {string}',
  async function (this: AgroWorld, bedName: string, cropName: string) {
    const bedId = named(this, bedName);
    const userId = fromMongoId((await storedBed(bedId)).userId);
    const plantInstanceId = named(this, cropName);
    const { plantId } = this;
    assert.exists(plantId, 'No plant was seeded');
    const entries = [
      CultivationLogEntryMother.forBed({ userId, bedId }),
      CultivationLogEntryMother.withoutOptionalFields({ userId, bedId }),
      CultivationLogEntryMother.forCrop({ userId, bedId, plantInstanceId }),
      CultivationLogEntryMother.of(
        { type: 'harvest', scope: 'bed' },
        { userId, bedId, plantId }
      )
    ];
    const repository = suite().container.resolve<CultivationLogEntryRepository>(
      'cultivationLogEntryRepository'
    );
    for (const entry of entries) await repository.create(entry);

    seededEntries.set(this, await storedEntries());
  }
);

Then(
  'the stored crop {string} should have been removed with its bed',
  async function (this: AgroWorld, cropName: string) {
    const crop = await rawCollection('plant_instances').findOne({
      _id: toMongoId(named(this, cropName))
    });
    assert.exists(crop, `Crop ${cropName} not found`);
    const bed = await storedBed(fromMongoId(crop.bedId));

    assert.strictEqual(crop.instanceStatus, 'removed');
    assert.strictEqual(crop.removedAt, bed.deletedAt);
  }
);

Then(
  'the cultivation log should be unchanged since it was seeded',
  async function (this: AgroWorld) {
    const seeded = seededEntries.get(this);
    assert.isNotEmpty(seeded, 'No cultivation log entry was seeded');

    assert.deepEqual(await storedEntries(), seeded);
  }
);
