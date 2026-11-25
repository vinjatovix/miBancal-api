import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { OpenMeteoForecastPayload } from '../../../../src/Contexts/Weather/Forecast/mappers/openMeteoForecastMapper.js';
import type { OpenMeteoArchivePayload } from '../../../../src/Contexts/Weather/History/mappers/openMeteoArchiveMapper.js';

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
