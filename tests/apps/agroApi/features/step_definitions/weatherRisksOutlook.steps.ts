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

type DayBody = { date: string; inSeason: boolean; infection?: string };

type EntryBody = Record<string, unknown> & {
  slug: string;
  approximate: boolean;
  daysWithoutWeather: number;
  days: DayBody[];
  infectionEvents: Record<string, string>[];
  attention: string;
};

type OutlookBody = Record<string, unknown> & {
  weatherRisks?: EntryBody[];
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
  const humidHours = optionalNumber(row.humidHours);
  const precipitation = optionalNumber(row.precipitation);

  return {
    date,
    ...(mean !== undefined && { mean }),
    ...(humidHours !== undefined && { humidHours }),
    ...(precipitation !== undefined && { precipitation })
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
  const { weatherRisks = [] } = await responseOutlook(world);
  const entry = weatherRisks.find((item) => item.slug === slug);
  if (entry === undefined) {
    assert.fail(`The outlook has no weather risk for ${slug}`);
  }
  return entry;
};

const slugsOf = (list: string): string[] =>
  list.split(',').map((slug) => slug.trim());

const expectedDay = (row: Record<string, string>, date: string): DayBody => {
  const infection = row.infection?.trim();
  return {
    date,
    inSeason: cellIn(row, 'inSeason') === 'true',
    ...(infection !== undefined && infection !== '' && { infection })
  };
};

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
  'the outlook should list exactly the weather risks of {string}',
  async function (this: AgroWorld, slugs: string) {
    const { weatherRisks = [] } = await responseOutlook(this);

    assert.deepStrictEqual(
      weatherRisks.map(({ slug }) => slug),
      slugsOf(slugs)
    );
  }
);

Then(
  'the outlook should list no weather risk',
  async function (this: AgroWorld) {
    assert.deepStrictEqual((await responseOutlook(this)).weatherRisks, []);
  }
);

Then(
  'the weather risk of {string} should be',
  async function (this: AgroWorld, slug: string, docString: string) {
    const {
      days: _days,
      infectionEvents: _events,
      ...entry
    } = await responseEntry(this, slug);

    assert.deepStrictEqual(entry, JSON.parse(docString));
  }
);

Then(
  'the weather risk of {string} should never be at attention now or soon',
  async function (this: AgroWorld, slug: string) {
    assert.notInclude(
      ['now', 'soon'],
      (await responseEntry(this, slug)).attention
    );
  }
);

Then(
  'the weather risk of {string} should mark the days:',
  async function (this: AgroWorld, slug: string, table: DataTable) {
    const expected = table
      .hashes()
      .flatMap((row) => rowDays(row).map((date) => expectedDay(row, date)));

    assert.deepStrictEqual((await responseEntry(this, slug)).days, expected);
  }
);

Then(
  'the weather risk of {string} should report the infection events:',
  async function (this: AgroWorld, slug: string, table: DataTable) {
    assert.deepStrictEqual(
      (await responseEntry(this, slug)).infectionEvents,
      table.hashes()
    );
  }
);

Then(
  'the weather risk of {string} should report no infection event',
  async function (this: AgroWorld, slug: string) {
    assert.deepStrictEqual(
      (await responseEntry(this, slug)).infectionEvents,
      []
    );
  }
);

Then(
  'the weather risk of {string} should be marked approximate',
  async function (this: AgroWorld, slug: string) {
    assert.strictEqual((await responseEntry(this, slug)).approximate, true);
  }
);

Then(
  'the weather risk of {string} should count {int} days without weather',
  async function (this: AgroWorld, slug: string, days: number) {
    assert.strictEqual(
      (await responseEntry(this, slug)).daysWithoutWeather,
      days
    );
  }
);
