import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { OutlookSiteWeatherReader } from '../../../../../../src/Contexts/Agro/shared/infrastructure/weather/OutlookSiteWeatherReader.js';
import {
  Coordinates,
  GeographicCell
} from '../../../../../../src/Contexts/shared/domain/spatial/index.js';
import { TestError } from '../../../../../../src/shared/errors/index.js';
import { CellClimatologyMother } from '../../../../Weather/Climatology/domain/CellClimatologyMother.js';
import { ForecastProviderFake } from '../../../../Weather/Forecast/__mocks__/ForecastProviderFake.js';
import { DailyWeatherRecordMother } from '../../../../Weather/History/domain/DailyWeatherRecordMother.js';
import {
  clockAt,
  OUTLOOK_PRECISION,
  weatherOutlookFixture
} from '../../../../Weather/Outlook/__mocks__/weatherOutlookFixture.js';
import { day } from '../../domain/siteWeather/SiteWeatherMother.js';

const MADRID = { latitude: 40.4168, longitude: -3.7038 };
const MADRID_NEARBY = { latitude: 40.4171, longitude: -3.7035 };
const VIGO = { latitude: 42.2406, longitude: -8.7207 };
const cellOf = (coordinates: { latitude: number; longitude: number }) =>
  GeographicCell.fromCoordinates(
    Coordinates.fromPrimitives(coordinates),
    OUTLOOK_PRECISION
  ).value;

const readerFixture = (clock?: () => Date) => {
  const weather = weatherOutlookFixture(
    new ForecastProviderFake({ timezone: 'UTC' }),
    clock
  );

  return {
    ...weather,
    reader: new OutlookSiteWeatherReader({
      getWeatherOutlook: weather.outlook,
      weatherGeohashPrecision: OUTLOOK_PRECISION
    })
  };
};

describe('OutlookSiteWeatherReader', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('asks for one outlook per distinct site', async () => {
    const { outlook, reader } = readerFixture();
    const execute = jest.spyOn(outlook, 'execute');

    const sites = await reader.read([
      { siteId: 'a', coordinates: MADRID },
      { siteId: 'a', coordinates: MADRID },
      { siteId: 'b', coordinates: VIGO }
    ]);

    expect(execute).toHaveBeenCalledTimes(2);
    expect([...sites.keys()].sort((a, b) => a.localeCompare(b))).toEqual([
      'a',
      'b'
    ]);
  });

  it('asks the provider once for two sites in the same weather cell', async () => {
    const { provider, reader } = readerFixture();

    await reader.read([
      { siteId: 'a', coordinates: MADRID },
      { siteId: 'b', coordinates: MADRID_NEARBY }
    ]);

    expect(provider.calls).toBe(1);
  });

  it('reads one outlook for the sites of one weather cell, from their earliest past day, and gives it to each', async () => {
    const { outlook, reader } = readerFixture();
    const execute = jest.spyOn(outlook, 'execute');

    const sites = await reader.read([
      { siteId: 'a', coordinates: MADRID, pastFrom: day('2026-06-15') },
      { siteId: 'b', coordinates: MADRID_NEARBY, pastFrom: day('2026-06-01') }
    ]);

    expect(execute.mock.calls).toEqual([[{ ...MADRID, from: '2026-06-01' }]]);
    expect(sites.size).toBe(2);
    expect(sites.get('a')).toBe(sites.get('b'));
  });

  it('starts the outlooks of different weather cells together', async () => {
    const { outlook, reader } = readerFixture();
    const read = outlook.execute.bind(outlook);
    const started: string[] = [];
    let release: () => void = () => undefined;
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    jest.spyOn(outlook, 'execute').mockImplementation(async (input) => {
      started.push(cellOf(input));
      await released;

      return read(input);
    });

    const reading = reader.read([
      { siteId: 'a', coordinates: MADRID },
      { siteId: 'b', coordinates: VIGO },
      { siteId: 'c', coordinates: MADRID_NEARBY }
    ]);
    await new Promise((resolve) => {
      setImmediate(resolve);
    });
    const startedBeforeRelease = [...started];
    release();
    const sites = await reading;

    expect(startedBeforeRelease).toEqual([cellOf(MADRID), cellOf(VIGO)]);
    expect([...sites.keys()]).toEqual(['a', 'c', 'b']);
  });

  it('sends the earliest past day as the start of the outlook', async () => {
    const { outlook, reader } = readerFixture();
    const execute = jest.spyOn(outlook, 'execute');

    await reader.read([
      { siteId: 'a', coordinates: MADRID, pastFrom: day('2026-06-01') }
    ]);

    expect(execute).toHaveBeenCalledWith({ ...MADRID, from: '2026-06-01' });
  });

  it('keeps the earliest past day when one site is asked for twice', async () => {
    const { outlook, reader } = readerFixture();
    const execute = jest.spyOn(outlook, 'execute');

    await reader.read([
      { siteId: 'a', coordinates: MADRID, pastFrom: day('2026-06-01') },
      { siteId: 'a', coordinates: MADRID, pastFrom: day('2026-06-15') }
    ]);

    expect(execute.mock.calls).toEqual([[{ ...MADRID, from: '2026-06-01' }]]);
  });

  it('turns the days into calendar days and drops days without both values', async () => {
    const { history, reader } = readerFixture(clockAt('2026-06-10T08:00:00Z'));
    await history.replaceDays([
      ...DailyWeatherRecordMother.between({
        cell: cellOf(MADRID),
        from: '2026-06-01',
        to: '2026-06-01'
      }),
      ...DailyWeatherRecordMother.between({
        cell: cellOf(MADRID),
        from: '2026-06-02',
        to: '2026-06-02',
        temperatureOn: () => ({ min: 5 })
      })
    ]);

    const site = (
      await reader.read([
        { siteId: 'a', coordinates: MADRID, pastFrom: day('2026-06-01') }
      ])
    ).get('a');

    expect(site?.today.toString()).toBe('2026-06-10');
    expect(site?.pastOn(day('2026-06-01'))).toEqual({ min: 8, max: 18 });
    expect(site?.pastOn(day('2026-06-02'))).toBeUndefined();
    expect(site?.forecast[0]?.day.toString()).toBe('2026-06-10');
  });

  it('gives the weather of a past or forecast day and nothing for another day', async () => {
    const { history, reader } = readerFixture(clockAt('2026-06-10T08:00:00Z'));
    await history.replaceDays(
      DailyWeatherRecordMother.between({
        cell: cellOf(MADRID),
        from: '2026-06-01',
        to: '2026-06-01',
        agronomic: true,
        humidHours: 6
      })
    );

    const site = (
      await reader.read([
        { siteId: 'a', coordinates: MADRID, pastFrom: day('2026-06-01') }
      ])
    ).get('a');

    expect(site?.weatherOn(day('2026-06-01'))).toEqual({
      min: 8,
      max: 18,
      mean: 13,
      humidHours: 6,
      precipitation: 1.2
    });
    expect(site?.weatherOn(day('2026-06-10'))).toEqual({ min: 12, max: 24 });
    expect(site?.weatherOn(day('2026-05-31'))).toBeUndefined();
  });

  it('names the last day the forecast holds', async () => {
    const { reader } = readerFixture(clockAt('2026-06-10T08:00:00Z'));

    const site = (
      await reader.read([{ siteId: 'a', coordinates: MADRID }])
    ).get('a');

    expect(site?.lastForecastDay?.toString()).toBe('2026-06-25');
  });

  it('names no last forecast day when no forecast could be obtained', async () => {
    const weather = weatherOutlookFixture(
      new ForecastProviderFake().becomeUnavailable(),
      clockAt('2026-06-10T08:00:00Z')
    );
    const reader = new OutlookSiteWeatherReader({
      getWeatherOutlook: weather.outlook,
      weatherGeohashPrecision: OUTLOOK_PRECISION
    });

    const site = (
      await reader.read([{ siteId: 'a', coordinates: MADRID }])
    ).get('a');

    expect(site?.forecast).toEqual([]);
    expect(site?.lastForecastDay).toBeUndefined();
  });

  it("reads the typical temperatures from the cell's climatology, 29 February included", async () => {
    const { climatologies, reader } = readerFixture();
    await climatologies.save(
      CellClimatologyMother.computed({ cell: cellOf(MADRID), min: 3, max: 13 })
    );

    const site = (
      await reader.read([{ siteId: 'a', coordinates: MADRID }])
    ).get('a');

    expect(site?.typical?.on(day('2028-02-29'))).toEqual({ min: 3, max: 13 });
  });

  it('gives no typical temperatures without a climatology', async () => {
    const { reader } = readerFixture();

    const site = (
      await reader.read([{ siteId: 'a', coordinates: MADRID }])
    ).get('a');

    expect(site).not.toHaveProperty('typical');
  });

  it('lets a storage error through', async () => {
    const { history, reader } = readerFixture();
    jest
      .spyOn(history, 'findDailyWeather')
      .mockRejectedValue(new TestError('storage down'));

    await expect(
      reader.read([
        { siteId: 'a', coordinates: MADRID, pastFrom: day('2020-01-01') }
      ])
    ).rejects.toBeInstanceOf(TestError);
  });
});
