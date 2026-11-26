import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { OutlookSiteWeatherReader } from '../../../../../../src/Contexts/Agro/PlantInstances/infrastructure/weather/OutlookSiteWeatherReader.js';
import {
  Coordinates,
  GeographicCell
} from '../../../../../../src/Contexts/shared/domain/spatial/index.js';
import { TestError } from '../../../../../../src/shared/errors/index.js';
import { CellClimatologyMother } from '../../../../Weather/Climatology/domain/CellClimatologyMother.js';
import { ForecastProviderFake } from '../../../../Weather/Forecast/__mocks__/ForecastProviderFake.js';
import { DailyWeatherRecordMother } from '../../../../Weather/History/domain/DailyWeatherRecordMother.js';
import {
  OUTLOOK_PRECISION,
  temperatureOutlookFixture
} from '../../../../Weather/Outlook/__mocks__/temperatureOutlookFixture.js';
import { day } from '../../domain/thermal/SiteWeatherMother.js';

const MADRID = { latitude: 40.4168, longitude: -3.7038 };
const MADRID_NEARBY = { latitude: 40.4171, longitude: -3.7035 };
const VIGO = { latitude: 42.2406, longitude: -8.7207 };
const cellOf = (coordinates: { latitude: number; longitude: number }) =>
  GeographicCell.fromCoordinates(
    Coordinates.fromPrimitives(coordinates),
    OUTLOOK_PRECISION
  ).value;

const readerFixture = () => {
  const weather = temperatureOutlookFixture(
    new ForecastProviderFake({ timezone: 'UTC' })
  );

  return {
    ...weather,
    reader: new OutlookSiteWeatherReader({
      getTemperatureOutlook: weather.outlook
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
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-06-10T08:00:00Z'));
    const { history, reader } = readerFixture();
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
      .spyOn(history, 'findDailyTemperatures')
      .mockRejectedValue(new TestError('storage down'));

    await expect(
      reader.read([
        { siteId: 'a', coordinates: MADRID, pastFrom: day('2020-01-01') }
      ])
    ).rejects.toBeInstanceOf(TestError);
  });
});
