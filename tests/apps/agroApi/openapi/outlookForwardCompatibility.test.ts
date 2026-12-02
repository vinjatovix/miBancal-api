import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { load } from 'js-yaml';
import { z } from 'zod';

const OPEN_API_SPEC_PATH = path.resolve(
  process.cwd(),
  'src/apps/agroApi/openapi/openapi.yaml'
);

const describedSchema = z.object({ description: z.string() });

const reasonOf = z.object({
  properties: z.object({ reason: describedSchema })
});

const contractSchema = z.object({
  components: z.object({
    schemas: z.object({
      OutlookAttention: describedSchema,
      OutlookCropWarning: describedSchema,
      AnomalyOutlookUnavailable: reasonOf,
      ThermalProgressUnavailable: reasonOf
    })
  })
});

const publishedDescriptions = (): Record<string, string> => {
  const { schemas } = contractSchema.parse(
    load(readFileSync(OPEN_API_SPEC_PATH, 'utf8'))
  ).components;

  return {
    OutlookAttention: schemas.OutlookAttention.description,
    OutlookCropWarning: schemas.OutlookCropWarning.description,
    'AnomalyOutlookUnavailable.reason':
      schemas.AnomalyOutlookUnavailable.properties.reason.description,
    'ThermalProgressUnavailable.reason':
      schemas.ThermalProgressUnavailable.properties.reason.description
  };
};

const flattened = (text: string): string => text.replaceAll(/\s+/g, ' ');

describe('extensible codes in the published contract', () => {
  const descriptions = publishedDescriptions();

  it.each(Object.keys(descriptions))(
    'tells clients that %s may grow and that an unknown value is unavailable',
    (name) => {
      const description = flattened(descriptions[name] ?? '');

      expect(description).toContain('unknown value');
      expect(description).toContain('may grow');
    }
  );
});
