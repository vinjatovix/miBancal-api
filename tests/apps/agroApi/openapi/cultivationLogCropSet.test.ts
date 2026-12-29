import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { load } from 'js-yaml';
import { z } from 'zod';

import { MAX_CROP_SET } from '../../../../src/Contexts/Agro/shared/domain/cropSet.js';

const OPEN_API_SPEC_PATH = path.resolve(
  process.cwd(),
  'src/apps/agroApi/openapi/openapi.yaml'
);

const CROP_SET_REF = {
  $ref: '#/components/schemas/CultivationLogCropSet'
};

const requestSchema = z.object({
  properties: z.record(z.string(), z.unknown())
});

const contractSchema = z.object({
  components: z.object({
    schemas: z.object({
      CultivationLogCropSet: z.object({
        type: z.string(),
        minItems: z.number(),
        maxItems: z.number(),
        uniqueItems: z.boolean()
      }),
      RecordCultivationLogWateringRequest: requestSchema,
      RecordCultivationLogFertilizationRequest: requestSchema,
      RecordCultivationLogPruningRequest: requestSchema,
      RecordCultivationLogHarvestRequest: requestSchema,
      RecordCultivationLogTreatmentRequest: requestSchema,
      RecordCultivationLogRecoveryRequest: requestSchema,
      RecordCultivationLogTransplantRequest: requestSchema
    })
  })
});

describe('the set of crops of the cultivation log in the published OpenAPI contract', () => {
  const { schemas } = contractSchema.parse(
    load(readFileSync(OPEN_API_SPEC_PATH, 'utf8'))
  ).components;

  it('holds from one crop to the limit of the domain, without repeats', () => {
    expect(schemas.CultivationLogCropSet).toEqual({
      type: 'array',
      minItems: 1,
      maxItems: MAX_CROP_SET,
      uniqueItems: true
    });
  });

  it.each([
    'RecordCultivationLogWateringRequest',
    'RecordCultivationLogFertilizationRequest',
    'RecordCultivationLogPruningRequest',
    'RecordCultivationLogHarvestRequest',
    'RecordCultivationLogTreatmentRequest',
    'RecordCultivationLogRecoveryRequest'
  ] as const)('can be sent in a %s', (request) => {
    expect(schemas[request].properties.plantInstanceIds).toEqual(CROP_SET_REF);
  });

  it('cannot be sent in a transplant', () => {
    expect(
      schemas.RecordCultivationLogTransplantRequest.properties
    ).not.toHaveProperty('plantInstanceIds');
  });
});
