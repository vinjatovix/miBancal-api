import { type DataTable, Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';
import request, { type Response } from 'supertest';

import {
  assertBedEnvironment,
  type BedEnvironment
} from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import {
  assertBedType,
  type BedType
} from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import type { PlantThermalMilestonePrimitives } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantThermalPrimitives.js';
import type { ThermalMilestoneName } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/ThermalMilestoneName.js';
import type { ThermalOriginEvent } from '../../../../../src/Contexts/Agro/Plants/domain/entities/types/ThermalOriginEvent.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import type { MongoClimatologyDocument } from '../../../../../src/Contexts/Weather/Climatology/infrastructure/persistence/types/MongoClimatologyDocument.js';
import { toCellClimatologyDocument } from '../../../../../src/Contexts/Weather/Climatology/mappers/cellClimatologyDocument.js';
import { random } from '../../../../Contexts/shared/fixtures/random.js';
import { CellClimatologyMother } from '../../../../Contexts/Weather/Climatology/domain/CellClimatologyMother.js';
import { buildForecastSnapshot } from '../../../../Contexts/Weather/Forecast/__seeders__/forecastSnapshotSeeder.js';
import { BedSeeder } from '../shared/seeders/index.js';
import {
  cellOf,
  currentResponse,
  rawCollection,
  seedCropInCurrentBed,
  seedWeatherDaily,
  storeCachedForecast,
  storedBed,
  suite,
  tokenFor,
  type AgroWorld,
  type DailyTemperatures
} from './utils/index.js';

type SiteCoordinates = { latitude: number; longitude: number };

type MilestoneBody = Record<string, unknown> & {
  milestone: string;
  state: string;
  projection?: Record<string, unknown>;
};

type ProgressBody = Record<string, unknown> & {
  status: string;
  milestones?: MilestoneBody[];
};

const MS_PER_DAY = 86_400_000;
const FORECAST_DAYS = 16;

type RecentDays = DailyTemperatures & { count: number };

const NO_RECENT_DAYS: RecentDays = { count: 0, min: 0, max: 0 };

const sitesOf = new WeakMap<AgroWorld, Map<string, SiteCoordinates>>();

const dayFromToday = (offset: number): string =>
  new Date(Date.now() + offset * MS_PER_DAY).toISOString().slice(0, 10);

const named = (world: AgroWorld, name: string): string => {
  const id = world.namedIds.get(name);
  if (id === undefined) {
    assert.fail(`Nothing named ${name} was seeded`);
  }
  return id;
};

const coordinatesOf = (world: AgroWorld, siteName: string): SiteCoordinates => {
  const coordinates = sitesOf.get(world)?.get(siteName);
  if (coordinates === undefined) {
    assert.fail(`Site ${siteName} has no coordinates`);
  }
  return coordinates;
};

const createSite = async (
  world: AgroWorld,
  name: string,
  coordinates?: SiteCoordinates
): Promise<void> => {
  const response: Response = await request(suite().httpServer)
    .post('/api/v1/locations')
    .set('Authorization', `Bearer ${tokenFor(world, 'user')}`)
    .send({ id: random.uuid(), name, ...coordinates })
    .expect(201);

  world.namedIds.set(name, (response.body as { id: string }).id);
  if (coordinates !== undefined) {
    const sites = sitesOf.get(world) ?? new Map<string, SiteCoordinates>();
    sites.set(name, coordinates);
    sitesOf.set(world, sites);
  }
};

const createBed = async (
  world: AgroWorld,
  name: string,
  siteName: string,
  kind: { environment?: BedEnvironment; bedType?: BedType }
): Promise<void> => {
  const bed = await BedSeeder(
    suite().httpServer,
    tokenFor(world, 'user')
  ).createOne({ name, locationId: named(world, siteName), ...kind });

  world.namedIds.set(name, bed.id);
};

const milestonesFrom = (table: DataTable): PlantThermalMilestonePrimitives[] =>
  table.hashes().map((row) => ({
    milestone: row.milestone as ThermalMilestoneName,
    targetGdd: Number(row.targetGdd),
    fromEvent: row.fromEvent as ThermalOriginEvent,
    ...(row.approximate === 'yes' && { approximate: true })
  }));

const createThermalPlant = async (
  world: AgroWorld,
  thermal: {
    baseTemperature: number;
    upperCutoff?: number;
    milestones: PlantThermalMilestonePrimitives[];
  }
): Promise<void> => {
  const plant = await suite().seeders.plant.createWithThermal(thermal, {
    'identity.family': world.familyId
  });
  assert.exists(
    plant.id,
    'PlantSeeder created no plant with a thermal profile'
  );
  world.plantId = plant.id;
};

type Move = { bedName: string; daysAgo: number };

const moveRecords = async (
  world: AgroWorld,
  firstBedName: string,
  moves: readonly Move[]
): Promise<Record<string, unknown>[]> => {
  const [firstBed, legs] = await Promise.all([
    storedBed(named(world, firstBedName)),
    Promise.all(
      moves.map(async ({ bedName, daysAgo }) => ({
        to: await storedBed(named(world, bedName)),
        daysAgo
      }))
    )
  ]);
  const records: Record<string, unknown>[] = [];
  let from = firstBed;

  for (const { to, daysAgo } of legs) {
    records.push({
      transplantedAt: dayFromToday(-daysAgo),
      fromBedId: from._id,
      ...(from.locationId !== undefined && { fromLocationId: from.locationId }),
      toBedId: to._id,
      ...(to.locationId !== undefined && { toLocationId: to.locationId })
    });
    from = to;
  }

  return records;
};

const seedCrop = async (
  world: AgroWorld,
  cropName: string,
  bedName: string,
  fields: Record<string, unknown>
): Promise<void> => {
  world.bedId = named(world, bedName);
  const cropId = random.uuid();
  await seedCropInCurrentBed(world, { _id: toMongoId(cropId), ...fields });
  world.namedIds.set(cropName, cropId);
};

const forecastAt = async (
  world: AgroWorld,
  siteName: string,
  temperaturesOn: (offset: number) => DailyTemperatures,
  recentDays: RecentDays = NO_RECENT_DAYS
): Promise<void> => {
  const coordinates = coordinatesOf(world, siteName);
  const snapshot = buildForecastSnapshot({
    cell: cellOf(coordinates.latitude, coordinates.longitude),
    coordinates,
    freshness: 'fresh',
    timezone: 'UTC',
    recentDays: Array.from({ length: recentDays.count }, (_, index) => ({
      date: dayFromToday(index - recentDays.count),
      min: recentDays.min,
      max: recentDays.max
    }))
  });

  await storeCachedForecast({
    ...snapshot,
    days: snapshot.days.slice(0, FORECAST_DAYS).map((entry, offset) => {
      const { min, max } = temperaturesOn(offset);
      return { ...entry, temperature: { min, max, mean: (min + max) / 2 } };
    })
  });
};

const responseProgress = async (world: AgroWorld): Promise<ProgressBody> => {
  const body = (await currentResponse(world)).body as {
    thermalProgress?: ProgressBody;
  };
  assert.isObject(body.thermalProgress, 'The crop has no thermalProgress');
  return body.thermalProgress as ProgressBody;
};

const responseMilestone = async (
  world: AgroWorld,
  name: string
): Promise<MilestoneBody> => {
  const progress = await responseProgress(world);
  const milestone = progress.milestones?.find(
    (entry) => entry.milestone === name
  );
  if (milestone === undefined) {
    assert.fail(`The progress has no ${name} milestone`);
  }
  return milestone;
};

const responseProjection = async (
  world: AgroWorld,
  name: string
): Promise<Record<string, unknown>> => {
  const { projection } = await responseMilestone(world, name);
  assert.isObject(projection, `The ${name} milestone has no projection`);
  return projection as Record<string, unknown>;
};

Given(
  'a site {string} at {float}, {float}',
  async function (
    this: AgroWorld,
    name: string,
    latitude: number,
    longitude: number
  ) {
    await createSite(this, name, { latitude, longitude });
  }
);

Given(
  'a site {string} without coordinates',
  async function (this: AgroWorld, name: string) {
    await createSite(this, name);
  }
);

Given(
  'an outdoor garden bed {string} in site {string}',
  async function (this: AgroWorld, name: string, siteName: string) {
    await createBed(this, name, siteName, {
      environment: 'outdoor',
      bedType: 'in_ground'
    });
  }
);

Given(
  'a/an {word} bed {string} of type {word} in site {string}',
  async function (
    this: AgroWorld,
    environment: string,
    name: string,
    bedType: string,
    siteName: string
  ) {
    await createBed(this, name, siteName, {
      environment: assertBedEnvironment(environment),
      bedType: assertBedType(bedType)
    });
  }
);

Given(
  'a bed {string} without environment in site {string}',
  async function (this: AgroWorld, name: string, siteName: string) {
    await createBed(this, name, siteName, {});
  }
);

Given(
  'a plant with base {float} °C and cut-off {float} °C has the milestones:',
  async function (
    this: AgroWorld,
    baseTemperature: number,
    upperCutoff: number,
    table: DataTable
  ) {
    await createThermalPlant(this, {
      baseTemperature,
      upperCutoff,
      milestones: milestonesFrom(table)
    });
  }
);

Given(
  'a plant with base {float} °C and no cut-off has the milestones:',
  async function (this: AgroWorld, baseTemperature: number, table: DataTable) {
    await createThermalPlant(this, {
      baseTemperature,
      milestones: milestonesFrom(table)
    });
  }
);

Given(
  'a crop {string} sown {int} days ago grows in bed {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    daysAgo: number,
    bedName: string
  ) {
    await seedCrop(this, cropName, bedName, { sownAt: dayFromToday(-daysAgo) });
  }
);

Given(
  'a crop {string} to be sown in {int} days grows in bed {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    daysAhead: number,
    bedName: string
  ) {
    await seedCrop(this, cropName, bedName, {
      sownAt: dayFromToday(daysAhead),
      growthStatus: 'seeded'
    });
  }
);

const seedMovedCrop = async (
  world: AgroWorld,
  cropName: string,
  firstBedName: string,
  table: DataTable,
  sowingFields: Record<string, unknown>
): Promise<void> => {
  const moves = table.hashes().map((row) => ({
    bedName: row.to as string,
    daysAgo: Number(row.daysAgo)
  }));
  const transplants = await moveRecords(world, firstBedName, moves);
  const last = moves.at(-1);
  assert.exists(last, 'A moved crop needs at least one move');

  await seedCrop(world, cropName, last.bedName, {
    ...sowingFields,
    transplantedAt: dayFromToday(-last.daysAgo),
    transplants
  });
};

Given(
  'a crop {string} sown {int} days ago in bed {string} was moved:',
  async function (
    this: AgroWorld,
    cropName: string,
    daysAgo: number,
    firstBedName: string,
    table: DataTable
  ) {
    await seedMovedCrop(this, cropName, firstBedName, table, {
      sownAt: dayFromToday(-daysAgo)
    });
  }
);

const boughtSeedlingDays = (
  sownDaysAgo: number,
  plantedDaysAgo: number,
  sownAtEstimated: boolean
): Record<string, unknown> => ({
  sownAt: dayFromToday(-sownDaysAgo),
  boughtSeedling: {
    plantedAt: dayFromToday(-plantedDaysAgo),
    ...(sownAtEstimated && { sownAtEstimated })
  }
});

Given(
  'a bought seedling {string} sown {int} days ago and planted {int} days ago grows in bed {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    sownDaysAgo: number,
    plantedDaysAgo: number,
    bedName: string
  ) {
    await seedCrop(
      this,
      cropName,
      bedName,
      boughtSeedlingDays(sownDaysAgo, plantedDaysAgo, false)
    );
  }
);

Given(
  'a bought seedling {string} with an estimated sowing day {int} days ago, planted {int} days ago, grows in bed {string}',
  async function (
    this: AgroWorld,
    cropName: string,
    sownDaysAgo: number,
    plantedDaysAgo: number,
    bedName: string
  ) {
    await seedCrop(
      this,
      cropName,
      bedName,
      boughtSeedlingDays(sownDaysAgo, plantedDaysAgo, true)
    );
  }
);

Given(
  'a bought seedling {string} sown {int} days ago and planted {int} days ago in bed {string} was moved:',
  async function (
    this: AgroWorld,
    cropName: string,
    sownDaysAgo: number,
    plantedDaysAgo: number,
    firstBedName: string,
    table: DataTable
  ) {
    await seedMovedCrop(
      this,
      cropName,
      firstBedName,
      table,
      boughtSeedlingDays(sownDaysAgo, plantedDaysAgo, false)
    );
  }
);

Given(
  'site {string} recorded {float} to {float} °C on each of the last {int} days',
  async function (
    this: AgroWorld,
    siteName: string,
    min: number,
    max: number,
    days: number
  ) {
    const { latitude, longitude } = coordinatesOf(this, siteName);
    await seedWeatherDaily(
      latitude,
      longitude,
      dayFromToday(-days),
      dayFromToday(-1),
      { temperatures: { min, max } }
    );
  }
);

Given(
  'site {string} recorded {float} to {float} °C from {int} to {int} days ago',
  async function (
    this: AgroWorld,
    siteName: string,
    min: number,
    max: number,
    fromDaysAgo: number,
    toDaysAgo: number
  ) {
    const { latitude, longitude } = coordinatesOf(this, siteName);
    await seedWeatherDaily(
      latitude,
      longitude,
      dayFromToday(-fromDaysAgo),
      dayFromToday(-toDaysAgo),
      { temperatures: { min, max } }
    );
  }
);

Given(
  'site {string} has a forecast of {float} to {float} °C for the next 16 days',
  async function (this: AgroWorld, siteName: string, min: number, max: number) {
    await forecastAt(this, siteName, () => ({ min, max }));
  }
);

Given(
  'site {string} has a forecast of {float} to {float} °C for the next 16 days and recent days of {float} to {float} °C for the last {int} days',
  async function (
    this: AgroWorld,
    siteName: string,
    min: number,
    max: number,
    recentMin: number,
    recentMax: number,
    count: number
  ) {
    await forecastAt(this, siteName, () => ({ min, max }), {
      count,
      min: recentMin,
      max: recentMax
    });
  }
);

Given(
  'site {string} has typical temperatures of {float} to {float} °C',
  async function (this: AgroWorld, siteName: string, min: number, max: number) {
    const { latitude, longitude } = coordinatesOf(this, siteName);
    const climatology = CellClimatologyMother.computed({
      cell: cellOf(latitude, longitude),
      min,
      max
    });

    await suite()
      .client.db()
      .collection<MongoClimatologyDocument>('weather_climatology')
      .insertOne(toCellClimatologyDocument(climatology));
  }
);

Then(
  'the crop thermal progress should be tracked as of today',
  async function (this: AgroWorld) {
    const progress = await responseProgress(this);
    assert.strictEqual(progress.status, 'tracked');
    assert.strictEqual(progress.asOf, dayFromToday(0));
  }
);

Then(
  'the crop thermal progress should be unavailable because {string}',
  async function (this: AgroWorld, reason: string) {
    assert.deepEqual(await responseProgress(this), {
      status: 'unavailable',
      reason
    });
  }
);

Then(
  'the {word} milestone should be {word}',
  async function (this: AgroWorld, name: string, state: string) {
    assert.strictEqual((await responseMilestone(this, name)).state, state);
  }
);

Then(
  'the {word} milestone should count from {int} days ago',
  async function (this: AgroWorld, name: string, daysAgo: number) {
    assert.strictEqual(
      (await responseMilestone(this, name)).countsFrom,
      dayFromToday(-daysAgo)
    );
  }
);

Then(
  'the {word} milestone should count from {int} days ahead',
  async function (this: AgroWorld, name: string, daysAhead: number) {
    assert.strictEqual(
      (await responseMilestone(this, name)).countsFrom,
      dayFromToday(daysAhead)
    );
  }
);

Then(
  'the {word} milestone should have accumulated {float} degree days at {int} %',
  async function (
    this: AgroWorld,
    name: string,
    accumulatedGdd: number,
    percent: number
  ) {
    const milestone = await responseMilestone(this, name);
    assert.strictEqual(milestone.accumulatedGdd, accumulatedGdd);
    assert.strictEqual(milestone.percent, percent);
  }
);

Then(
  'the {word} milestone should have been reached {int} days ago',
  async function (this: AgroWorld, name: string, daysAgo: number) {
    const milestone = await responseMilestone(this, name);
    assert.strictEqual(milestone.reachedAt, dayFromToday(-daysAgo));
    assert.notProperty(milestone, 'projection');
  }
);

Then(
  'the {word} milestone should hold only the fields {string}',
  async function (this: AgroWorld, name: string, fields: string) {
    assert.sameMembers(
      Object.keys(await responseMilestone(this, name)),
      fields.split(',').map((field) => field.trim())
    );
  }
);

Then(
  'the {word} milestone should have an approximate target',
  async function (this: AgroWorld, name: string) {
    assert.strictEqual((await responseMilestone(this, name)).approximate, true);
  }
);

Then(
  'the {word} milestone should have a precise target',
  async function (this: AgroWorld, name: string) {
    assert.strictEqual(
      (await responseMilestone(this, name)).approximate,
      false
    );
  }
);

Then(
  'the {word} milestone should be expected in {int} days',
  async function (this: AgroWorld, name: string, daysAhead: number) {
    assert.deepEqual(await responseProjection(this, name), {
      kind: 'forecast',
      expectedAt: dayFromToday(daysAhead)
    });
  }
);

Then(
  'the {word} milestone should be expected between {int} and {int} days ahead',
  async function (
    this: AgroWorld,
    name: string,
    earliest: number,
    latest: number
  ) {
    assert.deepEqual(await responseProjection(this, name), {
      kind: 'typicalRange',
      earliestAt: dayFromToday(earliest),
      latestAt: dayFromToday(latest)
    });
  }
);

Then(
  'the {word} milestone should be expected from {int} days ahead and not before {int} days ahead',
  async function (
    this: AgroWorld,
    name: string,
    earliest: number,
    latestAfter: number
  ) {
    assert.deepEqual(await responseProjection(this, name), {
      kind: 'typicalRange',
      earliestAt: dayFromToday(earliest),
      latestAfter: dayFromToday(latestAfter)
    });
  }
);

Then(
  'the {word} milestone should not be projected because {string}',
  async function (this: AgroWorld, name: string, reason: string) {
    assert.deepEqual(await responseProjection(this, name), {
      kind: 'unavailable',
      reason
    });
  }
);

Then(
  'the crop thermal progress should warn {string}',
  async function (this: AgroWorld, warning: string) {
    assert.deepEqual((await responseProgress(this)).warnings, [warning]);
  }
);

Then(
  'the {word} milestone should count from an estimated sowing day',
  async function (this: AgroWorld, name: string) {
    assert.strictEqual(
      (await responseMilestone(this, name)).countsFromEstimated,
      true
    );
  }
);

Then(
  'the {word} milestone should count from a recorded day',
  async function (this: AgroWorld, name: string) {
    assert.notProperty(
      await responseMilestone(this, name),
      'countsFromEstimated'
    );
  }
);

Then(
  'the crop thermal progress should have no warnings',
  async function (this: AgroWorld) {
    assert.deepEqual((await responseProgress(this)).warnings, []);
  }
);

Then(
  'the crop thermal progress should count {int} days indoors and {int} days without weather',
  async function (this: AgroWorld, indoors: number, withoutWeather: number) {
    const progress = await responseProgress(this);
    assert.strictEqual(progress.daysIndoors, indoors);
    assert.strictEqual(progress.daysWithoutWeather, withoutWeather);
  }
);

Then(
  'no embedded crop should carry thermal progress',
  async function (this: AgroWorld) {
    const body = (await currentResponse(this)).body as {
      plantInstances?: Array<Record<string, unknown>>;
    };
    assert.isNotEmpty(body.plantInstances ?? [], 'The bed embeds no crop');
    for (const crop of body.plantInstances ?? []) {
      assert.notProperty(crop, 'thermalProgress');
    }
  }
);

Then(
  'the listed crops should be {string} in order',
  async function (this: AgroWorld, cropNames: string) {
    const body = (await currentResponse(this)).body as {
      data?: Array<{ id: string }>;
    };
    assert.deepEqual(
      (body.data ?? []).map(({ id }) => id),
      cropNames.split(',').map((name) => named(this, name.trim()))
    );
  }
);

const mentionsThermalProgress = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.some(mentionsThermalProgress);
  if (typeof value !== 'object' || value === null) return false;

  return Object.entries(value).some(
    ([key, nested]) =>
      key === 'thermalProgress' || mentionsThermalProgress(nested)
  );
};

Then(
  'the response should carry no thermal progress anywhere',
  async function (this: AgroWorld) {
    assert.isFalse(mentionsThermalProgress((await currentResponse(this)).body));
  }
);

Given(
  'the bed {string} has no location',
  async function (this: AgroWorld, bedName: string) {
    await rawCollection('beds').updateOne(
      { _id: toMongoId(named(this, bedName)) },
      { $unset: { locationId: '' } }
    );
  }
);

Given(
  'the site {string} was deleted',
  async function (this: AgroWorld, siteName: string) {
    await rawCollection('locations').updateOne(
      { _id: toMongoId(named(this, siteName)) },
      { $set: { status: 'deleted', deletedAt: new Date() } }
    );
  }
);

Given(
  'the crop {string} is harvested',
  async function (this: AgroWorld, cropName: string) {
    await rawCollection('plant_instances').updateOne(
      { _id: toMongoId(named(this, cropName)) },
      { $set: { growthStatus: 'harvested' } }
    );
  }
);
