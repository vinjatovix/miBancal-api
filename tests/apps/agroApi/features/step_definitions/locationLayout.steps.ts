import { Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';
import request, { type Response } from 'supertest';

import { assertBedType } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { BedSeeder } from '../shared/seeders/index.js';
import {
  currentResponse,
  rawCollection,
  seedCropInCurrentBed,
  suite,
  tokenFor,
  type AgroWorld
} from './utils/index.js';

const LAYOUT_BED_SIZE = { width: 120, height: 200 } as const;

const namedId = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  if (id === undefined) {
    assert.fail(`Nothing named ${name} was seeded`);
  }
  return id;
};

const seedNamedBed = async (
  world: AgroWorld,
  name: string,
  locationName: string,
  bedType: string
): Promise<string> => {
  const bed = await BedSeeder(
    suite().httpServer,
    tokenFor(world, 'user')
  ).createOne({
    name,
    locationId: namedId(world, locationName),
    ...LAYOUT_BED_SIZE,
    ...(bedType === '' ? {} : { bedType: assertBedType(bedType) })
  });

  world.namedIds.set(name, bed.id);
  world.bedId = bed.id;

  return bed.id;
};

// Placing a bed on the canvas is a location write; the scenario state is
// written to storage so the When step stays the only request under test.
const placeOnCanvas = async (
  bedId: string,
  x: number,
  y: number
): Promise<void> => {
  await rawCollection('beds').updateOne(
    { _id: toMongoId(bedId) },
    { $set: { position: { x, y }, rotation: 0, netOrientation: 0 } }
  );
};

Given(
  'a location named {string} exists',
  async function (this: AgroWorld, name: string) {
    const response: Response = await request(suite().httpServer)
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${tokenFor(this, 'user')}`)
      .send({
        id: random.uuid(),
        name,
        latitude: 40.4168,
        longitude: -3.7038
      })
      .expect(201);

    this.namedIds.set(name, (response.body as { id: string }).id);
  }
);

Given(
  'a bed {string} of type {string} is placed at {int}, {int} in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    bedType: string,
    x: number,
    y: number,
    locationName: string
  ) {
    const bedId = await seedNamedBed(this, name, locationName, bedType);
    await placeOnCanvas(bedId, x, y);
  }
);

Given(
  'a bed {string} with no type is placed at {int}, {int} in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    x: number,
    y: number,
    locationName: string
  ) {
    const bedId = await seedNamedBed(this, name, locationName, '');
    await placeOnCanvas(bedId, x, y);
  }
);

Given(
  'an unplaced bed {string} of type {string} exists in location {string}',
  async function (
    this: AgroWorld,
    name: string,
    bedType: string,
    locationName: string
  ) {
    await seedNamedBed(this, name, locationName, bedType);
  }
);

Given(
  'a crop named {string} of the {word} plant grows in bed {string} at {int}, {int}',
  async function (
    this: AgroWorld,
    cropName: string,
    role: string,
    bedName: string,
    x: number,
    y: number
  ) {
    const plantId = role === 'source' ? this.sourcePlantId : this.targetPlantId;
    if (plantId === undefined) {
      assert.fail(`No ${role} plant was seeded`);
    }

    this.bedId = namedId(this, bedName);
    const cropId = random.uuid();
    await seedCropInCurrentBed(this, {
      _id: toMongoId(cropId),
      plantId: toMongoId(plantId),
      position: { x, y }
    });
    this.namedIds.set(cropName, cropId);
  }
);

type LayoutBedSummary = { id: string; bedType?: string };
type LayoutEdge = {
  sourcePlantInstanceId: string;
  targetPlantInstanceId: string;
};
type LayoutBody = {
  placedBeds: LayoutBedSummary[];
  unplacedBeds: LayoutBedSummary[];
  companionGraph: LayoutEdge[];
};

const layoutBody = async (world: AgroWorld): Promise<LayoutBody> =>
  (await currentResponse(world)).body as LayoutBody;

const listedBed = async (
  world: AgroWorld,
  bedName: string,
  list: 'placedBeds' | 'unplacedBeds'
): Promise<LayoutBedSummary> => {
  const bedId = namedId(world, bedName);
  const summary = (await layoutBody(world))[list].find(
    (bed) => bed.id === bedId
  );
  if (summary === undefined) {
    assert.fail(`Bed ${bedName} is not among the ${list}`);
  }
  return summary;
};

Then(
  'the layout should list the {word} bed {string} with type {string}',
  async function (
    this: AgroWorld,
    placement: string,
    bedName: string,
    bedType: string
  ) {
    const list = placement === 'placed' ? 'placedBeds' : 'unplacedBeds';

    assert.propertyVal(
      await listedBed(this, bedName, list),
      'bedType',
      bedType
    );
  }
);

Then(
  'the layout should list the placed bed {string} without a type',
  async function (this: AgroWorld, bedName: string) {
    assert.notProperty(await listedBed(this, bedName, 'placedBeds'), 'bedType');
  }
);

Then(
  'the layout should not list the bed {string}',
  async function (this: AgroWorld, bedName: string) {
    const bedId = namedId(this, bedName);
    const { placedBeds, unplacedBeds } = await layoutBody(this);

    assert.notInclude(
      [...placedBeds, ...unplacedBeds].map((bed) => bed.id),
      bedId
    );
  }
);

Then(
  'the companion graph should not involve the crop {string}',
  async function (this: AgroWorld, cropName: string) {
    const cropId = namedId(this, cropName);
    const { companionGraph } = await layoutBody(this);

    assert.isFalse(
      companionGraph.some(
        (edge) =>
          edge.sourcePlantInstanceId === cropId ||
          edge.targetPlantInstanceId === cropId
      ),
      `The companion graph links the seedbed crop ${cropName}`
    );
  }
);

Then('the companion graph should be empty', async function (this: AgroWorld) {
  assert.isEmpty((await layoutBody(this)).companionGraph);
});

Then(
  'the bed {string} should be stored at {int}, {int}',
  async function (this: AgroWorld, bedName: string, x: number, y: number) {
    const bed = await rawCollection('beds').findOne({
      _id: toMongoId(namedId(this, bedName))
    });

    assert.deepEqual((bed as { position?: unknown } | null)?.position, {
      x,
      y
    });
  }
);
