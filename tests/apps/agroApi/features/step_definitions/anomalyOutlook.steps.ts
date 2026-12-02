import { type DataTable, Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';

import type {
  EmergencePoint,
  EmergenceThresholdPrimitives
} from '../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { PestEmergenceMother } from '../../../../Contexts/Agro/Anomalies/domain/emergence/PestEmergenceMother.js';
import {
  currentResponse,
  seedWeatherDaily,
  siteCoordinatesOf,
  suite,
  type AgroWorld
} from './utils/index.js';

type ThresholdBody = Record<string, unknown> & {
  point: string;
  projection?: Record<string, unknown>;
};

type WindowBody = Record<string, unknown> & {
  slug: string;
  thresholds: ThresholdBody[];
};

type OutlookBody = Record<string, unknown> & {
  emergenceWindows?: WindowBody[];
};

const thresholdsOf = (table: DataTable): EmergenceThresholdPrimitives[] =>
  table.hashes().map((row) => ({
    point: row.point as EmergencePoint,
    degreeDays: Number(row.degreeDays),
    ...(row.approximate === 'yes' && { approximate: true })
  }));

const responseOutlook = async (world: AgroWorld): Promise<OutlookBody> =>
  (await currentResponse(world)).body as OutlookBody;

const responseWindow = async (
  world: AgroWorld,
  slug: string
): Promise<WindowBody> => {
  const outlook = await responseOutlook(world);
  const window = outlook.emergenceWindows?.find((entry) => entry.slug === slug);
  if (window === undefined) {
    assert.fail(`The outlook has no window for ${slug}`);
  }
  return window;
};

const responseThreshold = async (
  world: AgroWorld,
  point: string,
  slug: string
): Promise<ThresholdBody> => {
  const { thresholds } = await responseWindow(world, slug);
  const threshold = thresholds.find((entry) => entry.point === point);
  if (threshold === undefined) {
    assert.fail(`The window of ${slug} has no ${point} threshold`);
  }
  return threshold;
};

const assertProjection = async (
  world: AgroWorld,
  point: string,
  slug: string,
  expected: Record<string, string>
): Promise<void> => {
  const threshold = await responseThreshold(world, point, slug);

  assert.strictEqual(threshold.state, 'expected');
  assert.notProperty(threshold, 'reachedAt');
  assert.deepStrictEqual(threshold.projection, expected);
};

Given(
  'a seeded pest {string} with base {float} °C counted from month {int} day {int} has the thresholds:',
  async function (
    this: AgroWorld,
    slug: string,
    baseTemperature: number,
    month: number,
    day: number,
    table: DataTable
  ) {
    const anomaly = await suite().seeders.anomaly.withEmergence(
      slug,
      PestEmergenceMother.complete({
        baseTemperature,
        countFrom: { month, day },
        thresholds: thresholdsOf(table)
      })
    );
    this.namedIds.set(slug, anomaly.id);
  }
);

Given(
  'site {string} recorded {float} to {float} °C from {string} to {string}',
  async function (
    this: AgroWorld,
    siteName: string,
    min: number,
    max: number,
    from: string,
    to: string
  ) {
    const { latitude, longitude } = siteCoordinatesOf(this, siteName);
    await seedWeatherDaily(latitude, longitude, from, to, {
      temperatures: { min, max }
    });
  }
);

Then(
  'the anomaly outlook should be available as of {string} in the {word} hemisphere',
  async function (this: AgroWorld, asOf: string, hemisphere: string) {
    const {
      emergenceWindows,
      favourableConditions,
      cropsWithoutAnomalyList,
      ...outlook
    } = await responseOutlook(this);

    assert.deepStrictEqual(outlook, {
      status: 'available',
      asOf,
      hemisphere
    });
    assert.isArray(emergenceWindows);
    assert.isArray(favourableConditions);
    assert.isArray(cropsWithoutAnomalyList);
  }
);

Then(
  'the anomaly outlook should be unavailable because {string}',
  async function (this: AgroWorld, reason: string) {
    assert.deepStrictEqual(await responseOutlook(this), {
      status: 'unavailable',
      reason
    });
  }
);

Then(
  'the outlook should list exactly the pests {string}',
  async function (this: AgroWorld, slugs: string) {
    const { emergenceWindows = [] } = await responseOutlook(this);

    assert.deepStrictEqual(
      emergenceWindows.map(({ slug }) => slug),
      slugs.split(',').map((slug) => slug.trim())
    );
  }
);

Then('the outlook should list no pest', async function (this: AgroWorld) {
  assert.deepStrictEqual((await responseOutlook(this)).emergenceWindows, []);
});

Then(
  'the outlook window of {string} should be',
  async function (this: AgroWorld, slug: string, docString: string) {
    assert.deepStrictEqual(
      await responseWindow(this, slug),
      JSON.parse(docString)
    );
  }
);

Then(
  'the outlook window of {string} should have accumulated {float} degree days from {string}',
  async function (
    this: AgroWorld,
    slug: string,
    accumulatedDegreeDays: number,
    countFrom: string
  ) {
    const window = await responseWindow(this, slug);

    assert.strictEqual(window.accumulatedDegreeDays, accumulatedDegreeDays);
    assert.strictEqual(window.countFrom, countFrom);
    assert.strictEqual(window.started, true);
  }
);

Then(
  'the outlook window of {string} should not have started, counting from {string}',
  async function (this: AgroWorld, slug: string, countFrom: string) {
    const window = await responseWindow(this, slug);

    assert.strictEqual(window.started, false);
    assert.strictEqual(window.countFrom, countFrom);
    assert.strictEqual(window.accumulatedDegreeDays, 0);
    assert.strictEqual(window.daysWithoutWeather, 0);
  }
);

Then(
  'the outlook window of {string} should count {int} days without weather',
  async function (this: AgroWorld, slug: string, days: number) {
    assert.strictEqual(
      (await responseWindow(this, slug)).daysWithoutWeather,
      days
    );
  }
);

Then(
  'the {word} threshold of {string} should have been reached on {string}',
  async function (
    this: AgroWorld,
    point: string,
    slug: string,
    reachedAt: string
  ) {
    const threshold = await responseThreshold(this, point, slug);

    assert.strictEqual(threshold.state, 'reached');
    assert.strictEqual(threshold.reachedAt, reachedAt);
    assert.notProperty(threshold, 'projection');
  }
);

Then(
  'the {word} threshold of {string} should be expected on {string}',
  async function (
    this: AgroWorld,
    point: string,
    slug: string,
    expectedAt: string
  ) {
    await assertProjection(this, point, slug, {
      kind: 'forecast',
      expectedAt
    });
  }
);

Then(
  'the {word} threshold of {string} should be expected between {string} and {string}',
  async function (
    this: AgroWorld,
    point: string,
    slug: string,
    earliestAt: string,
    latestAt: string
  ) {
    await assertProjection(this, point, slug, {
      kind: 'typicalRange',
      earliestAt,
      latestAt
    });
  }
);

Then(
  'the {word} threshold of {string} should be expected from {string} and not before {string}',
  async function (
    this: AgroWorld,
    point: string,
    slug: string,
    earliestAt: string,
    latestAfter: string
  ) {
    await assertProjection(this, point, slug, {
      kind: 'typicalRange',
      earliestAt,
      latestAfter
    });
  }
);

Then(
  'the {word} threshold of {string} should not be projected because {string}',
  async function (
    this: AgroWorld,
    point: string,
    slug: string,
    reason: string
  ) {
    await assertProjection(this, point, slug, { kind: 'unavailable', reason });
  }
);

Then(
  'the thresholds of {string} should be {string} in order',
  async function (this: AgroWorld, slug: string, points: string) {
    const { thresholds } = await responseWindow(this, slug);

    assert.deepStrictEqual(
      thresholds.map(({ point }) => point),
      points.split(',').map((point) => point.trim())
    );
  }
);

Then(
  'the {word} threshold of {string} should be marked approximate',
  async function (this: AgroWorld, point: string, slug: string) {
    assert.strictEqual(
      (await responseThreshold(this, point, slug)).approximate,
      true
    );
  }
);

Then(
  'the {word} threshold of {string} should be marked precise',
  async function (this: AgroWorld, point: string, slug: string) {
    assert.strictEqual(
      (await responseThreshold(this, point, slug)).approximate,
      false
    );
  }
);
