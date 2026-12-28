import { Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import {
  fromMongoId,
  toMongoId
} from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import {
  cropIdsOf,
  currentResponse,
  idBehind,
  prepareRequest,
  rawCollection,
  registerCropGroup,
  seedCropInCurrentBed,
  type AgroWorld
} from './utils/index.js';

const GRID_COLUMNS = 5;
const GRID_STEP_CM = 20;
const GRID_MARGIN_CM = 10;

const gridPosition = (index: number): { x: number; y: number } => ({
  x: GRID_MARGIN_CM + (index % GRID_COLUMNS) * GRID_STEP_CM,
  y: GRID_MARGIN_CM + Math.floor(index / GRID_COLUMNS) * GRID_STEP_CM
});

const named = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  assert.exists(id, `Nothing named ${name} was seeded`);

  return id;
};

const storedReminderCrops = async (id: string): Promise<string[]> => {
  const document = await rawCollection('reminders').findOne({
    _id: toMongoId(id)
  });
  assert.exists(document, `Reminder ${id} is not stored`);
  const stored: unknown = document.plantInstanceIds;
  if (!Array.isArray(stored)) assert.fail(`Reminder ${id} stores no crop set`);

  return stored.map((cropId) => fromMongoId(cropId));
};

Given(
  '{int} growing crops {string} sown on {string} grow in bed {string}',
  async function (
    this: AgroWorld,
    count: number,
    group: string,
    sownAt: string,
    bedName: string
  ) {
    this.bedId = named(this, bedName);
    const names: string[] = [];

    for (let index = 0; index < count; index++) {
      const name = `${group}.${index + 1}`;
      const cropId = random.uuid();
      const fields = {
        _id: toMongoId(cropId),
        growthStatus: 'growing',
        sownAt,
        position: gridPosition(index)
      };
      await seedCropInCurrentBed(this, fields); // NOSONAR: the scenario's current bed is shared state, so crops are seeded one at a time
      this.namedIds.set(name, cropId);
      names.push(name);
    }

    registerCropGroup(this, group, names);
  }
);

When(
  'I plan a {word} reminder with id {string} on {string} for the crops {string} of bed {string}',
  function (
    this: AgroWorld,
    type: string,
    id: string,
    scheduledDate: string,
    crops: string,
    bedName: string
  ) {
    prepareRequest(this, {
      method: 'POST',
      route: '/api/v1/reminders',
      role: 'user',
      body: JSON.stringify({
        id,
        scope: 'crops',
        bedId: named(this, bedName),
        plantInstanceIds: cropIdsOf(this, crops),
        type,
        scheduledDate
      })
    });
  }
);

When(
  'I plan a {word} reminder with id {string} for {int} unknown crops of the bed',
  function (this: AgroWorld, type: string, id: string, count: number) {
    assert.exists(this.bedId, 'bedId not set');

    prepareRequest(this, {
      method: 'POST',
      route: '/api/v1/reminders',
      role: 'user',
      body: JSON.stringify({
        id,
        scope: 'crops',
        bedId: this.bedId,
        plantInstanceIds: Array.from({ length: count }, () => random.uuid()),
        type,
        scheduledDate: '2026-12-05'
      })
    });
  }
);

When(
  'I remove the crops {string} as {word} in one batch',
  function (this: AgroWorld, crops: string, reason: string) {
    prepareRequest(this, {
      method: 'DELETE',
      route: '/api/v1/plant-instances/batch',
      role: 'user',
      body: JSON.stringify({
        items: cropIdsOf(this, crops).map((id) => ({
          id,
          version: 0,
          reason
        }))
      })
    });
  }
);

Then(
  'the response reminder should hold the crops {string} in order',
  async function (this: AgroWorld, crops: string) {
    const response = await currentResponse(this);
    const body = response.body as { plantInstanceIds?: unknown };

    assert.deepEqual(body.plantInstanceIds, cropIdsOf(this, crops));
  }
);

Then(
  'the stored reminder {string} should hold the crops {string} in order',
  async function (this: AgroWorld, id: string, crops: string) {
    assert.deepEqual(
      await storedReminderCrops(idBehind(this, id)),
      cropIdsOf(this, crops)
    );
  }
);
