import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { load } from 'js-yaml';
import { z } from 'zod';

import { WEATHER_VARIABLES } from '../../../../src/Contexts/Weather/shared/domain/index.js';

const OPEN_API_SPEC_PATH = path.resolve(
  process.cwd(),
  'src/apps/agroApi/openapi/openapi.yaml'
);

const BASE_DAY_FIELDS = ['date', 'temperature', 'precipitation'];

const daySchema = z.object({
  additionalProperties: z.boolean().optional(),
  properties: z.record(z.string(), z.unknown())
});

const weatherContractSchema = z.object({
  components: z.object({
    schemas: z.object({
      WeatherVariable: z.object({
        enum: z.array(z.string()),
        'x-weather-applicability': z.record(
          z.string(),
          z.enum(['both', 'forecast'])
        )
      }),
      WeatherForecastDay: daySchema,
      WeatherHistoryDay: daySchema
    })
  })
});

const publishedCatalog = () => {
  const { schemas } = weatherContractSchema.parse(
    load(readFileSync(OPEN_API_SPEC_PATH, 'utf8'))
  ).components;
  return {
    selectable: schemas.WeatherVariable.enum,
    applicability: schemas.WeatherVariable['x-weather-applicability'],
    forecastDayFields: Object.keys(schemas.WeatherForecastDay.properties),
    historyDayFields: Object.keys(schemas.WeatherHistoryDay.properties),
    unlistedDayFieldsAllowed: {
      forecast: schemas.WeatherForecastDay.additionalProperties,
      history: schemas.WeatherHistoryDay.additionalProperties
    }
  };
};

const sorted = (names: ReadonlyArray<string>): string[] =>
  [...names].sort((left, right) => left.localeCompare(right));

describe('weather variable catalog in the published contract', () => {
  const catalog = publishedCatalog();

  it('lists exactly the domain catalog as selectable variables', () => {
    expect(catalog.selectable).toEqual([...WEATHER_VARIABLES]);
  });

  it('declares an applicability for every catalog name and nothing else', () => {
    expect(sorted(Object.keys(catalog.applicability))).toEqual(
      sorted(WEATHER_VARIABLES)
    );
  });

  it('describes a forecast day as the base fields plus every catalog name', () => {
    expect(sorted(catalog.forecastDayFields)).toEqual(
      sorted([...BASE_DAY_FIELDS, ...WEATHER_VARIABLES])
    );
  });

  it('describes a history day as the base fields plus every name that applies to history', () => {
    const historyNames = WEATHER_VARIABLES.filter(
      (name) => catalog.applicability[name] === 'both'
    );

    expect(sorted(catalog.historyDayFields)).toEqual(
      sorted([...BASE_DAY_FIELDS, ...historyNames])
    );
  });

  it('rejects a day carrying any field outside the catalog', () => {
    expect(catalog.unlistedDayFieldsAllowed).toEqual({
      forecast: false,
      history: false
    });
  });
});
