import { Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';

import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  currentResponse,
  rawCollection,
  seedGreenhouse,
  updateStoredDocument,
  type AgroWorld
} from './utils/index.js';

const namedId = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  if (id === undefined) {
    assert.fail(`Nothing named ${name} was seeded`);
  }
  return id;
};

const storedNamed = async (
  world: AgroWorld,
  collection: 'beds' | 'greenhouses',
  name: string
): Promise<Record<string, unknown>> => {
  const document = await rawCollection(collection).findOne({
    _id: toMongoId(namedId(world, name))
  });
  assert.exists(document, `${name} is not stored`);

  return document;
};

Given(
  'a greenhouse named {string} of {int} by {int} is placed at {int}, {int} in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    width: number,
    height: number,
    x: number,
    y: number,
    locationName: string
  ) {
    await seedGreenhouse(this, {
      name,
      locationId: namedId(this, locationName),
      size: { width, height },
      position: { x, y }
    });
  }
);

Given(
  'the greenhouse {string} is turned {int} degrees',
  async function (this: AgroWorld, name: string, rotation: number) {
    await updateStoredDocument('greenhouses', namedId(this, name), {
      $set: { rotation }
    });
  }
);

Given(
  'the greenhouse {string} is stored at version {int}',
  async function (this: AgroWorld, name: string, version: number) {
    await updateStoredDocument('greenhouses', namedId(this, name), {
      $set: { version }
    });
  }
);

Given(
  'an unplaced greenhouse named {string} exists in location {string}',
  async function (this: AgroWorld, name: string, locationName: string) {
    await seedGreenhouse(this, {
      name,
      locationId: namedId(this, locationName)
    });
  }
);

Given(
  'a soft-deleted greenhouse named {string} exists in location {string}',
  async function (this: AgroWorld, name: string, locationName: string) {
    await seedGreenhouse(this, {
      name,
      locationId: namedId(this, locationName),
      deleted: true
    });
  }
);

Given(
  "another user's greenhouse named {string} points at location {string}",
  async function (this: AgroWorld, name: string, locationName: string) {
    await seedGreenhouse(this, {
      name,
      locationId: namedId(this, locationName),
      owner: 'anotherUser'
    });
  }
);

Given(
  'the bed {string} is stored with the environment {string}',
  async function (this: AgroWorld, bedName: string, environment: string) {
    await updateStoredDocument('beds', namedId(this, bedName), {
      $set: { environment }
    });
  }
);

Then(
  'the greenhouse {string} should be stored at {int}, {int}',
  async function (this: AgroWorld, name: string, x: number, y: number) {
    const stored = await storedNamed(this, 'greenhouses', name);
    assert.deepEqual(stored.position, { x, y });
  }
);

Then(
  'the greenhouse {string} should not be stored on the canvas',
  async function (this: AgroWorld, name: string) {
    const stored = await storedNamed(this, 'greenhouses', name);
    assert.notProperty(stored, 'position');
  }
);

Then(
  'the stored greenhouse {string} should have status {string}',
  async function (this: AgroWorld, name: string, status: string) {
    const stored = await storedNamed(this, 'greenhouses', name);
    assert.strictEqual(stored.status, status);
  }
);

Then(
  'the stored bed {string} should have the environment {string}',
  async function (this: AgroWorld, name: string, environment: string) {
    const stored = await storedNamed(this, 'beds', name);
    assert.strictEqual(stored.environment, environment);
  }
);

Then(
  'the stored bed {string} should have no environment',
  async function (this: AgroWorld, name: string) {
    const stored = await storedNamed(this, 'beds', name);
    assert.notProperty(stored, 'environment');
  }
);

Then(
  'every copy should have the environment {string}',
  async function (this: AgroWorld, environment: string) {
    const copies = (await currentResponse(this)).body as {
      environment?: string;
    }[];
    assert.isNotEmpty(copies);
    for (const copy of copies) {
      assert.strictEqual(copy.environment, environment);
    }
  }
);
