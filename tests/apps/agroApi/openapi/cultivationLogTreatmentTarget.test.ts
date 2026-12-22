import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { load } from 'js-yaml';
import { z } from 'zod';

const OPEN_API_SPEC_PATH = path.resolve(
  process.cwd(),
  'src/apps/agroApi/openapi/openapi.yaml'
);

const treatmentDetailsSchema = z.object({
  components: z.object({
    schemas: z.object({
      CultivationLogTreatmentDetails: z.object({
        type: z.literal('object'),
        required: z.array(z.string()),
        properties: z.object({
          target: z.object({
            type: z.literal('string'),
            enum: z.array(z.string()),
            description: z.string()
          })
        })
      })
    })
  })
});

const loadTreatmentDetailsTarget = () => {
  const parsed = treatmentDetailsSchema.parse(
    load(readFileSync(OPEN_API_SPEC_PATH, 'utf8'))
  );

  return parsed.components.schemas.CultivationLogTreatmentDetails.properties
    .target;
};

describe('CultivationLogTreatmentDetails.target in published OpenAPI contract', () => {
  const target = loadTreatmentDetailsTarget();

  it('restricts target values to the domain treatment targets', () => {
    expect(target.enum).toEqual(['pest', 'fungus', 'disease']);
  });

  it('documents the target compatibility matrix per anomaly category in description', () => {
    expect(target.description).toContain('`pest` allows only `pest`');
    expect(target.description).toContain(
      '`disease` allows `fungus` or `disease`'
    );
    expect(target.description).toContain(
      '`disorder` allows any target (`pest`, `fungus`, `disease`)'
    );
    expect(target.description).toContain(
      'rejected with HTTP 400 (`details.target`)'
    );
  });
});
