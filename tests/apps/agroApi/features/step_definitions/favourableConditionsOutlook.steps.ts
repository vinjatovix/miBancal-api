import { type DataTable, Given, Then } from '@cucumber/cucumber';
import { assert } from 'chai';

import {
  currentResponse,
  siteCoordinatesOf,
  storeDailyWeather,
  storeForecastWeather,
  type AgroWorld,
  type DayMeasurements,
  type StoredDayMeasurements
} from './utils/index.js';

type WeatherSource = 'stored' | 'recent' | 'forecast';

type DayBody = { date: string; state: string };

type EntryBody = Record<string, unknown> & {
  slug: string;
  approximate: boolean;
  daysWithoutWeather: number;
  days: DayBody[];
  stretches: Record<string, string>[];
};

type OutlookBody = Record<string, unknown> & {
  favourableConditions?: EntryBody[];
};

const MS_PER_DAY = 86_400_000;

const daysBetween = (from: string, to: string): string[] => {
  const first = Date.parse(`${from}T00:00:00.000Z`);
  const count = (Date.parse(`${to}T00:00:00.000Z`) - first) / MS_PER_DAY + 1;

  return Array.from({ length: count }, (_value, offset) =>
    new Date(first + offset * MS_PER_DAY).toISOString().slice(0, 10)
  );
};

const cellIn = (row: Record<string, string>, column: string): string => {
  const value = row[column];
  if (value === undefined) {
    assert.fail(`The table needs a ${column} column`);
  }
  return value;
};

const rowDays = (row: Record<string, string>): string[] =>
  daysBetween(cellIn(row, 'from'), cellIn(row, 'to'));

const optionalNumber = (cell: string | undefined): number | undefined =>
  cell === undefined || cell.trim() === '' ? undefined : Number(cell);

const measurementsOf = (
  row: Record<string, string>,
  date: string
): DayMeasurements => {
  const mean = optionalNumber(row.mean);
  const relativeHumidityMean = optionalNumber(row.humidity);
  const leafWetnessProbabilityMean = optionalNumber(row.leafWetness);

  return {
    date,
    ...(mean !== undefined && { mean }),
    ...(relativeHumidityMean !== undefined && { relativeHumidityMean }),
    ...(leafWetnessProbabilityMean !== undefined && {
      leafWetnessProbabilityMean
    })
  };
};

const weatherRowsOf = (
  table: DataTable,
  source: WeatherSource
): DayMeasurements[] =>
  table
    .hashes()
    .filter((row) => row.source === source)
    .flatMap((row) => rowDays(row).map((date) => measurementsOf(row, date)));

const storedRowsOf = (table: DataTable): StoredDayMeasurements[] =>
  weatherRowsOf(table, 'stored').map((day) => {
    if (day.mean === undefined) {
      assert.fail(`The stored day ${day.date} needs a mean temperature`);
    }
    return { ...day, mean: day.mean };
  });

const responseOutlook = async (world: AgroWorld): Promise<OutlookBody> =>
  (await currentResponse(world)).body as OutlookBody;

const responseEntry = async (
  world: AgroWorld,
  slug: string
): Promise<EntryBody> => {
  const { favourableConditions = [] } = await responseOutlook(world);
  const entry = favourableConditions.find((item) => item.slug === slug);
  if (entry === undefined) {
    assert.fail(`The outlook has no favourable conditions for ${slug}`);
  }
  return entry;
};

const slugsOf = (list: string): string[] =>
  list.split(',').map((slug) => slug.trim());

Given(
  'site {string} has the weather:',
  async function (this: AgroWorld, siteName: string, table: DataTable) {
    const coordinates = siteCoordinatesOf(this, siteName);
    const recentDays = weatherRowsOf(table, 'recent');
    const days = weatherRowsOf(table, 'forecast');

    await storeDailyWeather(coordinates, storedRowsOf(table));
    if (recentDays.length > 0 || days.length > 0) {
      await storeForecastWeather(coordinates, { recentDays, days });
    }
  }
);

Then(
  'the outlook should list exactly the favourable conditions of {string}',
  async function (this: AgroWorld, slugs: string) {
    const { favourableConditions = [] } = await responseOutlook(this);

    assert.deepStrictEqual(
      favourableConditions.map(({ slug }) => slug),
      slugsOf(slugs)
    );
  }
);

Then(
  'the outlook should list no favourable conditions',
  async function (this: AgroWorld) {
    assert.deepStrictEqual(
      (await responseOutlook(this)).favourableConditions,
      []
    );
  }
);

Then(
  'the favourable conditions of {string} should be',
  async function (this: AgroWorld, slug: string, docString: string) {
    const {
      days: _days,
      stretches: _stretches,
      ...entry
    } = await responseEntry(this, slug);

    assert.deepStrictEqual(entry, JSON.parse(docString));
  }
);

Then(
  'the favourable conditions of {string} should mark the days:',
  async function (this: AgroWorld, slug: string, table: DataTable) {
    const expected = table.hashes().flatMap((row) =>
      rowDays(row).map((date) => ({
        date,
        state: cellIn(row, 'state')
      }))
    );

    assert.deepStrictEqual((await responseEntry(this, slug)).days, expected);
  }
);

Then(
  'the favourable conditions of {string} should report the stretches:',
  async function (this: AgroWorld, slug: string, table: DataTable) {
    assert.deepStrictEqual(
      (await responseEntry(this, slug)).stretches,
      table.hashes()
    );
  }
);

Then(
  'the favourable conditions of {string} should report no stretch',
  async function (this: AgroWorld, slug: string) {
    assert.deepStrictEqual((await responseEntry(this, slug)).stretches, []);
  }
);

Then(
  'the favourable conditions of {string} should be marked approximate',
  async function (this: AgroWorld, slug: string) {
    assert.strictEqual((await responseEntry(this, slug)).approximate, true);
  }
);

Then(
  'the favourable conditions of {string} should be marked precise',
  async function (this: AgroWorld, slug: string) {
    assert.strictEqual((await responseEntry(this, slug)).approximate, false);
  }
);

Then(
  'the favourable conditions of {string} should count {int} days without weather',
  async function (this: AgroWorld, slug: string, days: number) {
    assert.strictEqual(
      (await responseEntry(this, slug)).daysWithoutWeather,
      days
    );
  }
);
