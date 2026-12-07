import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { OpenMeteoForecastPayload } from '../../../../src/Contexts/Weather/Forecast/mappers/openMeteoForecastMapper.js';
import type { OpenMeteoArchivePayload } from '../../../../src/Contexts/Weather/History/mappers/openMeteoArchiveMapper.js';
import { addCivilDays } from '../../../../src/Contexts/Weather/shared/domain/index.js';
import type { OpenMeteoSeriesBlock } from '../../../../src/Contexts/Weather/shared/infrastructure/openMeteo/openMeteoAgronomy.js';

const FIXTURES_DIR = 'tests/Contexts/Weather/__fixtures__';

const loadFixture = <T>(name: string): T =>
  JSON.parse(
    readFileSync(resolve(process.cwd(), FIXTURES_DIR, name), 'utf-8')
  ) as T;

export const openMeteoForecastFixture = (): OpenMeteoForecastPayload =>
  loadFixture<OpenMeteoForecastPayload>('openMeteoForecastResponse.json');

export const openMeteoArchiveFixture = (): OpenMeteoArchivePayload =>
  loadFixture<OpenMeteoArchivePayload>('openMeteoArchiveResponse.json');

export const openMeteoArchiveBaseFixture = (): OpenMeteoArchivePayload =>
  loadFixture<OpenMeteoArchivePayload>('openMeteoArchiveBaseResponse.json');

const daysBefore = (first: string, count: number): string[] =>
  Array.from({ length: count }, (_, index) =>
    addCivilDays(first, index - count)
  );

const withLeadingDays = (
  daily: OpenMeteoSeriesBlock,
  count: number
): OpenMeteoSeriesBlock => {
  const time = daily.time ?? [];
  const series = Object.entries(daily).filter(([key]) => key !== 'time');

  return {
    ...Object.fromEntries(
      series.map(([key, values]) => [
        key,
        [
          ...Array.from({ length: count }, () => values?.[0] ?? null),
          ...(values ?? [])
        ]
      ])
    ),
    time: [...daysBefore(time[0] ?? '', count), ...time]
  };
};

const HOURS_PER_DAY = 24;
const LOCAL_DATE_LENGTH = 'YYYY-MM-DD'.length;

const withLeadingHours = (
  hourly: OpenMeteoSeriesBlock,
  count: number
): OpenMeteoSeriesBlock => {
  const time = hourly.time ?? [];
  const firstDay = time[0]?.slice(0, LOCAL_DATE_LENGTH) ?? '';
  const leadingTime = daysBefore(firstDay, count).flatMap((date) =>
    time
      .slice(0, HOURS_PER_DAY)
      .map((instant) => `${date}${instant.slice(LOCAL_DATE_LENGTH)}`)
  );
  const series = Object.entries(hourly).filter(([key]) => key !== 'time');

  return {
    ...Object.fromEntries(
      series.map(([key, values]) => [
        key,
        [
          ...Array.from({ length: count }, () =>
            (values ?? []).slice(0, HOURS_PER_DAY)
          ).flat(),
          ...(values ?? [])
        ]
      ])
    ),
    time: [...leadingTime, ...time]
  };
};

export const openMeteoForecastFixtureWithPastDays = (
  count: number
): OpenMeteoForecastPayload => {
  const payload = openMeteoForecastFixture();

  return {
    ...payload,
    daily: withLeadingDays(payload.daily ?? {}, count),
    hourly: withLeadingHours(payload.hourly ?? {}, count)
  };
};
