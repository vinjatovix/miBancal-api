import { z } from 'zod';

import {
  AMOUNT_UNITS,
  CONCENTRATION_UNITS,
  FERTILIZATION_METHODS,
  HANDOVER_DIRECTIONS,
  MULCH_MATERIALS,
  PRUNING_INTENSITIES,
  PRUNING_KINDS,
  SOIL_PREPARATION_METHODS,
  TREATMENT_TARGETS
} from '../../../../Contexts/Agro/CultivationLogs/domain/entities/types/index.js';

// Shape only, for what is sent and what is received: the bounds belong to the
// domain, which checks them on every write and on every read.

const productSchema = z.union([
  z.strictObject({ gardenInputSlug: z.string() }),
  z.strictObject({ name: z.string() })
]);

const doseFields = {
  amount: z
    .strictObject({ value: z.number(), unit: z.enum(AMOUNT_UNITS) })
    .exactOptional(),
  concentration: z
    .strictObject({ value: z.number(), unit: z.enum(CONCENTRATION_UNITS) })
    .exactOptional()
};

export const wateringDetailsSchema = z.strictObject({
  amountLiters: z.number().exactOptional()
});

export const fertilizationDetailsSchema = z.strictObject({
  product: productSchema,
  method: z.enum(FERTILIZATION_METHODS),
  ...doseFields
});

export const pruningDetailsSchema = z.strictObject({
  kind: z.enum(PRUNING_KINDS).exactOptional(),
  intensity: z.enum(PRUNING_INTENSITIES).exactOptional()
});

export const harvestDetailsSchema = z.strictObject({
  yieldGrams: z.number().exactOptional()
});

export const treatmentDetailsSchema = z.strictObject({
  target: z.enum(TREATMENT_TARGETS),
  product: productSchema,
  ...doseFields,
  anomalySlug: z.string().exactOptional()
});

export const transplantDetailsSchema = z.strictObject({
  fromBedId: z.uuid(),
  toBedId: z.uuid()
});

export const shownTransplantDetailsSchema = z.union([
  transplantDetailsSchema,
  transplantDetailsSchema.pick({ fromBedId: true }),
  transplantDetailsSchema.pick({ toBedId: true })
]);

export const recoveryDetailsSchema = z.strictObject({
  anomalySlug: z.string()
});

const holdsSomeDetail = (details: object): boolean =>
  Object.keys(details).length > 0;

const NO_DETAILS = 'must hold a detail, or be left out';

export const mulchingDetailsSchema = z
  .strictObject({ material: z.enum(MULCH_MATERIALS).exactOptional() })
  .refine(holdsSomeDetail, NO_DETAILS);

export const soilPreparationDetailsSchema = z
  .strictObject({ method: z.enum(SOIL_PREPARATION_METHODS).exactOptional() })
  .refine(holdsSomeDetail, NO_DETAILS);

export const seedlingPlantingDetailsSchema = z.strictObject({
  nursery: z.string()
});

export const handoverDetailsSchema = z.strictObject({
  direction: z.enum(HANDOVER_DIRECTIONS)
});
