import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { assert } from 'chai';

import {
  assertBedEnvironment,
  type BedEnvironment
} from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import {
  assertBedType,
  type BedType
} from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { BedSeeder } from '../shared/seeders/index.js';
import {
  assertDocumentUnchanged,
  currentResponse,
  prepareRequest,
  rawCollection,
  softDeleteDocument,
  suite,
  tokenFor,
  type AgroWorld
} from './utils/index.js';

Given('a bed exists', async function (this: AgroWorld) {
  const bedSeeder = BedSeeder(suite().httpServer, tokenFor(this, 'user'));
  const bed = await bedSeeder.createOne({});

  this.bedId = bed.id;
  if (bed.locationId) {
    this.locationId = bed.locationId;
  }
});

Given(
  'a bed named {string} exists for the user',
  async function (this: AgroWorld, name: string) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'user')
    ).createOne({ name });

    this.bedId = bed.id;
    this.namedIds.set(name, bed.id);
  }
);

Given(
  'a bed with id {string} exists for the user',
  async function (this: AgroWorld, id: string) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'user')
    ).createOne({ id });

    this.bedId = bed.id;
  }
);

Given(
  'a round bed of {int} cm exists',
  async function (this: AgroWorld, diameter: number) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'user')
    ).createOne({
      width: diameter,
      height: diameter,
      shape: { kind: 'circle' }
    });

    this.bedId = bed.id;
  }
);

Given(
  'a round bed of {int} cm exists with type {string}',
  async function (this: AgroWorld, diameter: number, bedType: string) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'user')
    ).createOne({
      width: diameter,
      height: diameter,
      shape: { kind: 'circle' },
      bedType: assertBedType(bedType)
    });

    this.bedId = bed.id;
  }
);

Given(
  'a bed of {int} by {int} cm exists',
  async function (this: AgroWorld, width: number, height: number) {
    const bed = await BedSeeder(
      suite().httpServer,
      tokenFor(this, 'user')
    ).createOne({ width, height });

    this.bedId = bed.id;
  }
);

Then(
  'the stored bed should have the shape {string}',
  async function (this: AgroWorld, kind: string) {
    const stored = await rawCollection('beds').findOne({
      _id: toMongoId(this.bedId ?? '')
    });

    assert.deepEqual((stored as { shape?: unknown } | null)?.shape, { kind });
  }
);

Then(
  'the stored bed should have the width {int} and the rotation {int}',
  async function (this: AgroWorld, width: number, rotation: number) {
    const stored = await rawCollection('beds').findOne({
      _id: toMongoId(this.bedId ?? '')
    });

    assert.propertyVal(stored, 'width', width);
    assert.propertyVal(stored, 'rotation', rotation);
  }
);

Given('the bed has a plant', async function (this: AgroWorld) {
  const bedId = this.bedId;
  if (bedId === undefined) {
    assert.fail('bedId not set');
  }

  const filter = { _id: toMongoId(bedId) };
  const bed = await rawCollection('beds').findOne(filter);
  if (bed === null) {
    assert.fail(`Bed ${bedId} not found`);
  }

  const cropId = random.uuid();
  await rawCollection('plant_instances').insertOne({
    _id: toMongoId(cropId),
    userId: bed.userId,
    bedId: toMongoId(bedId),
    plantId: toMongoId(random.uuid()),
    position: { x: 20, y: 20 },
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
  });

  this.cropId = cropId;
});

Given('a bed exists for another user', async function (this: AgroWorld) {
  const bedSeeder = BedSeeder(
    suite().httpServer,
    tokenFor(this, 'anotherUser')
  );
  const bed = await bedSeeder.createOne({});

  this.bedId = bed.id;
});

async function seedSoftDeletedBed(
  world: AgroWorld,
  deletedAt: Date
): Promise<void> {
  const bedSeeder = BedSeeder(suite().httpServer, tokenFor(world, 'user'));
  const bed = await bedSeeder.createOne({});
  const bedIdStr = bed.id.toString();

  world.storedDocument = await softDeleteDocument('beds', bedIdStr, {
    deleted: true,
    deletedAt: deletedAt.toISOString()
  });
  world.bedId = bedIdStr;
}

Given(
  'a soft-deleted bed exists for the current user',
  async function (this: AgroWorld) {
    await seedSoftDeletedBed(this, new Date());
  }
);

Given(
  'a soft-deleted bed exists for the current user, deleted {int} minutes ago',
  async function (this: AgroWorld, minutesAgo: number) {
    await seedSoftDeletedBed(this, new Date(Date.now() - minutesAgo * 60_000));
  }
);

When('I get the bed', function (this: AgroWorld) {
  if (!this.bedId) {
    throw new TypeError('bedId not set');
  }

  prepareRequest(this, {
    method: 'GET',
    route: `/api/v1/beds/${this.bedId}`,
    role: 'user'
  });
});

Then('the bed should be unchanged', async function (this: AgroWorld) {
  await assertDocumentUnchanged(this, 'beds', this.bedId);
});

Then(
  'the bed plantInstances should contain crop UUIDs',
  async function (this: AgroWorld) {
    const response = await currentResponse(this);
    const bed = response.body as { plantInstances: unknown[] };
    assert.isArray(bed.plantInstances);
    assert.isAbove(bed.plantInstances.length, 0);
    assert.isString(bed.plantInstances[0]);
  }
);

Then(
  'the bed plantInstances should contain full crop objects',
  async function (this: AgroWorld) {
    const response = await currentResponse(this);
    const bed = response.body as {
      plantInstances: Array<{ id: string; growthStatus: string }>;
    };
    assert.isArray(bed.plantInstances);
    assert.isAbove(bed.plantInstances.length, 0);
    assert.isObject(bed.plantInstances[0]);
    assert.exists(bed.plantInstances[0]?.growthStatus);
  }
);

type SeededClassification = { environment?: BedEnvironment; bedType?: BedType };

const classificationFrom = (
  environment: string,
  bedType: string
): SeededClassification => ({
  ...(environment !== '' && { environment: assertBedEnvironment(environment) }),
  ...(bedType !== '' && { bedType: assertBedType(bedType) })
});

type SeededSize = { width?: number; height?: number };

async function seedClassifiedBed(
  world: AgroWorld,
  classification: SeededClassification,
  size: SeededSize = {}
): Promise<void> {
  const bedSeeder = BedSeeder(suite().httpServer, tokenFor(world, 'user'));
  const bed = await bedSeeder.createOne({ ...classification, ...size });

  world.bedId = bed.id;
}

Given(
  'a bed exists with environment {string} and type {string}',
  async function (this: AgroWorld, environment: string, bedType: string) {
    await seedClassifiedBed(this, classificationFrom(environment, bedType));
  }
);

Given(
  'a bed exists with environment {string}',
  async function (this: AgroWorld, environment: string) {
    await seedClassifiedBed(this, classificationFrom(environment, ''));
  }
);

Given(
  'a bed exists with type {string}',
  async function (this: AgroWorld, bedType: string) {
    await seedClassifiedBed(this, classificationFrom('', bedType));
  }
);

Given(
  'a bed exists with type {string} of {int} by {int} cm',
  async function (
    this: AgroWorld,
    bedType: string,
    width: number,
    height: number
  ) {
    await seedClassifiedBed(this, classificationFrom('', bedType), {
      width,
      height
    });
  }
);

When(
  'I create a bed in location {string} with environment {string} and type {string}',
  function (
    this: AgroWorld,
    locationId: string,
    environment: string,
    bedType: string
  ) {
    const bedId = random.uuid();
    this.bedId = bedId;

    prepareRequest(this, {
      method: 'POST',
      route: '/api/v1/beds',
      role: 'user',
      body: JSON.stringify({
        id: bedId,
        locationId,
        name: 'Classified bed',
        width: 100,
        height: 100,
        depth: 30,
        ...classificationFrom(environment, bedType)
      })
    });
  }
);

const assertCarries = (
  body: object,
  field: 'environment' | 'bedType',
  expected: string
): void => {
  if (expected === '') {
    assert.notProperty(body, field);
    return;
  }
  assert.propertyVal(body, field, expected);
};

Then(
  'the response should carry environment {string} and type {string}',
  async function (this: AgroWorld, environment: string, bedType: string) {
    const body: unknown = (await currentResponse(this)).body;
    assert.isObject(body);

    assertCarries(body as object, 'environment', environment);
    assertCarries(body as object, 'bedType', bedType);
  }
);

async function storedBed(world: AgroWorld): Promise<object> {
  if (!world.bedId) {
    assert.fail('bedId not set');
  }

  const bed = await rawCollection('beds').findOne({
    _id: toMongoId(world.bedId)
  });
  if (bed === null) {
    assert.fail(`Bed ${world.bedId} not found`);
  }

  return bed;
}

Then(
  'the stored bed should hold {string} as {string}',
  async function (this: AgroWorld, value: string, field: string) {
    assert.propertyVal(await storedBed(this), field, value);
  }
);

Then(
  'the stored bed should not have the fields {string}',
  async function (this: AgroWorld, fields: string) {
    const bed = await storedBed(this);

    for (const field of fields.split(',')) {
      assert.notProperty(bed, field.trim());
    }
  }
);

Then('no bed should be stored with id {string}', async function (id: string) {
  const bed = await rawCollection('beds').findOne({ _id: toMongoId(id) });
  assert.isNull(bed, `Bed ${id} should not exist`);
});

type ListedClassification = { environment?: string; bedType?: string };

const holdsExactly = (
  bed: ListedClassification,
  { environment, bedType }: Record<string, string>
): boolean =>
  (bed.environment ?? '') === environment && (bed.bedType ?? '') === bedType;

Then(
  'the listed beds should include, one bed each:',
  async function (this: AgroWorld, table: DataTable) {
    const body: unknown = (await currentResponse(this)).body;
    assert.isArray(body);
    const unmatched = [...(body as ListedClassification[])];

    for (const expected of table.hashes()) {
      const index = unmatched.findIndex((bed) => holdsExactly(bed, expected));
      assert.isAtLeast(
        index,
        0,
        `No listed bed holds ${JSON.stringify(expected)}`
      );
      unmatched.splice(index, 1);
    }
  }
);
