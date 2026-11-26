import { z } from 'zod';

import {
  PLANT_FIELDS,
  PLANT_RELATIONS,
  type PlantField,
  type PlantRelation
} from '../../../../Contexts/Agro/Plants/application/queries/index.js';
import {
  PollinationType,
  SEASONS,
  ThermalMilestoneName,
  ThermalOriginEvent
} from '../../../../Contexts/Agro/Plants/domain/entities/types/index.js';
import type { PlantFilter } from '../../../../Contexts/Agro/Plants/domain/entities/types/PlantFilter.js';
import type { QueryOptions } from '../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import {
  booleanField,
  enumField,
  exactField,
  fieldsetSchema,
  identifierField,
  includeSchema,
  listField,
  listQuerySchema,
  monthItem,
  rangeField,
  readQuerySchema,
  textField,
  textItem
} from '../../shared/listQuerySchema.js';
import {
  boundedRecordSchema,
  emptyBody,
  emptyQuery,
  listSchema,
  longTextSchema,
  partialRangeSchema,
  rangeSchema,
  REQUEST_LIMITS,
  requiredLongTextSchema,
  requiredShortTextSchema,
  shortTextSchema,
  supportResourceSchema,
  trimmedShortTextSchema
} from '../../shared/requestSchemas.js';

// Required labels (names, types, frequencies…) use `requiredShortTextSchema`
// in create and update alike, so a PATCH cannot store what create rejects.
// Optional keys use `.exactOptional()` so the parsed body is assignable to the
// Plant DTOs under `exactOptionalPropertyTypes` without casts.

const monthSchema = z.number().int().min(1).max(12);

const monthsSchema = z.array(monthSchema).max(12);

// Repeated or incompatible types are a domain rule (`Pollination`).
const pollinationTypesSchema = z
  .array(z.enum(PollinationType))
  .min(1)
  .max(Object.keys(PollinationType).length);

const LIFECYCLES = ['annual', 'biennial', 'perennial'] as const;

const lifecycleSchema = z.enum(LIFECYCLES);

const seasonsSchema = z.array(z.enum(SEASONS)).min(1).max(SEASONS.length);

const labelListSchema = listSchema(shortTextSchema);

const textListSchema = listSchema(longTextSchema);

// Method names become storage paths: camelCase letters only.
const camelCaseKeySchema = z
  .string()
  .max(REQUEST_LIMITS.recordKeyLength)
  .regex(/^[a-z][a-zA-Z]*$/, { message: 'Method name must be camelCase' });

// Empty aliases are dropped by the domain, not rejected.
const aliasesSchema = listSchema(trimmedShortTextSchema);

// Anomaly slugs: kebab-case, `1..120`. Blanks/dups dropped by the domain.
const anomalySlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Expected a kebab-case slug'
  });

const anomaliesSchema = listSchema(anomalySlugSchema);

// Optional, but never blank when sent.
const harvestDescriptionSchema = z
  .string()
  .trim()
  .min(1)
  .max(REQUEST_LIMITS.longText);

// Cross-field rules (cut-off above base, unique names and citations, complete
// new profile) belong to the domain `PlantThermal`: it sees the resulting
// profile, not only the submitted fragment.
const thermalBaseTemperatureSchema = z.number().min(-5).max(35);

const thermalUpperCutoffSchema = z.number().max(50);

// A milestone is always sent whole: its description is omitted, never `null`.
const thermalMilestoneSchema = z.object({
  milestone: z.enum(ThermalMilestoneName),
  targetGdd: z.number().positive(),
  fromEvent: z.enum(ThermalOriginEvent),
  description: requiredLongTextSchema.exactOptional(),
  approximate: z.boolean().exactOptional()
});

const thermalMilestonesSchema = z
  .array(thermalMilestoneSchema)
  .min(1)
  .max(Object.keys(ThermalMilestoneName).length);

const thermalSourcesSchema = listSchema(requiredLongTextSchema);

const createThermalSchema = z.object({
  baseTemperature: thermalBaseTemperatureSchema,
  upperCutoff: thermalUpperCutoffSchema.exactOptional(),
  milestones: thermalMilestonesSchema,
  sources: thermalSourcesSchema.exactOptional()
});

const pruningItemSchema = z.object({
  type: requiredShortTextSchema,
  intensity: requiredShortTextSchema,
  seasons: seasonsSchema,
  frequencyPerYear: z.number(),
  bestPractices: textListSchema.exactOptional()
});

// The single shared support-resource shape; the plant's mandatory-image rule is
// enforced by the domain (`Plant.requireImage`), not by this schema.
const resourceItemSchema = supportResourceSchema;

// Optional, but never blank when sent.
const toxicityNotesSchema = z
  .string()
  .trim()
  .min(1)
  .max(REQUEST_LIMITS.longText);

// Safety facts: an absent key means "no data", so every key is optional.
const ecologicalTraitsSchema = z.object({
  edible: z.boolean().exactOptional(),
  toxic: z.boolean().exactOptional(),
  toxicityNotes: toxicityNotesSchema.exactOptional()
});

const ecologySchema = z.object({
  strategicBenefits: textListSchema.exactOptional()
});

const propagationMethodSchema = z.object({
  seasons: seasonsSchema.exactOptional(),
  estimatedTimeWeeks: rangeSchema.exactOptional(),
  bestPractices: textListSchema.exactOptional()
});

// PATCH: `.nullable()` marks the optional fields that `null` removes; required
// fields keep rejecting `null`.
const clearable = <T extends z.ZodType>(schema: T) =>
  schema.nullable().exactOptional();

const propagationMethodChangesSchema = z
  .object({
    seasons: clearable(seasonsSchema),
    estimatedTimeWeeks: clearable(partialRangeSchema),
    bestPractices: clearable(textListSchema)
  })
  .nullable();

const plantIdParams = z.object({
  id: z.uuid()
});

const plantIdOrSlugParams = z.object({
  id: z.string().trim().min(1)
});

const createPlantBody = z.object({
  id: z.uuid(),
  identity: z.object({
    name: z.object({
      primary: requiredShortTextSchema,
      aliases: aliasesSchema.exactOptional()
    }),
    scientificName: requiredShortTextSchema,
    family: requiredShortTextSchema
  }),
  traits: z.object({
    lifecycle: lifecycleSchema,
    size: z.object({
      height: rangeSchema,
      spread: rangeSchema
    }),
    spacingCm: rangeSchema,
    ecological: ecologicalTraitsSchema.exactOptional()
  }),
  phenology: z.object({
    // Omittable for plants that propagate vegetatively or have no viable
    // seeds; when present every sub-field invariant still applies.
    sowing: z
      .object({
        months: monthsSchema.min(1),
        seedsPerHole: rangeSchema,
        germinationDays: rangeSchema,
        methods: z.object({
          direct: z.object({ depthCm: rangeSchema }),
          starter: z.object({ depthCm: rangeSchema }).exactOptional()
        })
      })
      .exactOptional(),
    // Not every plant flowers or is harvested: those sections are optional,
    // and their months may be empty.
    flowering: z
      .object({
        months: monthsSchema,
        pollination: z
          .object({
            types: pollinationTypesSchema,
            agents: labelListSchema.exactOptional()
          })
          .exactOptional()
      })
      .exactOptional(),
    harvest: z
      .object({
        months: monthsSchema,
        description: harvestDescriptionSchema.exactOptional()
      })
      .exactOptional(),
    thermal: createThermalSchema.exactOptional()
  }),
  knowledge: z.object({
    rootSystem: z.object({
      type: requiredShortTextSchema,
      depthCm: rangeSchema,
      spreadCm: rangeSchema
    }),
    soil: z.object({
      ph: rangeSchema,
      availableDepthCm: rangeSchema
    }),
    light: z.object({
      hoursMin: z.number(),
      type: requiredShortTextSchema,
      preference: shortTextSchema.exactOptional()
    }),
    propagation: z.object({
      methods: boundedRecordSchema(camelCaseKeySchema, propagationMethodSchema)
    }),
    watering: z
      .object({
        frequency: requiredShortTextSchema,
        conditions: textListSchema.exactOptional()
      })
      .exactOptional(),
    pruning: listSchema(pruningItemSchema).exactOptional(),
    ecology: ecologySchema.exactOptional(),
    // Required: every plant has an image resource (checked by `Plant`).
    resources: listSchema(resourceItemSchema),
    notes: textListSchema.exactOptional()
  }),
  anomalies: anomaliesSchema.exactOptional()
});

export const createPlantRequest = {
  query: emptyQuery,
  body: createPlantBody
} satisfies RequestSchemas;

// An empty patch `{}` is a no-op (RFC 7396): the version check still applies.
const updatePlantBody = z.object({
  identity: z
    .object({
      name: z
        .object({
          primary: requiredShortTextSchema.exactOptional(),
          aliases: clearable(aliasesSchema)
        })
        .exactOptional(),
      scientificName: requiredShortTextSchema.exactOptional(),
      family: requiredShortTextSchema.exactOptional()
    })
    .exactOptional(),
  traits: z
    .object({
      lifecycle: lifecycleSchema.exactOptional(),
      size: z
        .object({
          height: partialRangeSchema.exactOptional(),
          spread: partialRangeSchema.exactOptional()
        })
        .exactOptional(),
      spacingCm: partialRangeSchema.exactOptional(),
      ecological: z
        .object({
          edible: clearable(z.boolean()),
          toxic: clearable(z.boolean()),
          toxicityNotes: clearable(toxicityNotesSchema)
        })
        .exactOptional()
    })
    .exactOptional(),
  phenology: z
    .object({
      // `null` clears the block; a partial object merges when sowing exists, or
      // must be a full valid block when the plant has none. Sub-field
      // invariants hold whenever a value is supplied.
      sowing: clearable(
        z.object({
          months: monthsSchema.min(1).exactOptional(),
          seedsPerHole: partialRangeSchema.exactOptional(),
          germinationDays: partialRangeSchema.exactOptional(),
          methods: z
            .object({
              direct: z
                .object({ depthCm: partialRangeSchema.exactOptional() })
                .exactOptional(),
              starter: clearable(
                z.object({ depthCm: partialRangeSchema.exactOptional() })
              )
            })
            .exactOptional()
        })
      ),
      // `types` is optional here: it replaces the stored list, and the domain
      // rejects a new pollination without one.
      flowering: z
        .object({
          months: monthsSchema.exactOptional(),
          pollination: clearable(
            z.object({
              types: pollinationTypesSchema.exactOptional(),
              agents: clearable(labelListSchema)
            })
          )
        })
        .exactOptional(),
      harvest: z
        .object({
          months: monthsSchema.exactOptional(),
          description: clearable(harvestDescriptionSchema)
        })
        .exactOptional(),
      // `baseTemperature` and `milestones` are required while a profile
      // exists, so they reject `null`.
      thermal: clearable(
        z.object({
          baseTemperature: thermalBaseTemperatureSchema.exactOptional(),
          upperCutoff: clearable(thermalUpperCutoffSchema),
          milestones: thermalMilestonesSchema.exactOptional(),
          sources: clearable(thermalSourcesSchema)
        })
      )
    })
    .exactOptional(),
  knowledge: z
    .object({
      rootSystem: z
        .object({
          type: requiredShortTextSchema.exactOptional(),
          depthCm: partialRangeSchema.exactOptional(),
          spreadCm: partialRangeSchema.exactOptional()
        })
        .exactOptional(),
      soil: z
        .object({
          ph: partialRangeSchema.exactOptional(),
          availableDepthCm: partialRangeSchema.exactOptional()
        })
        .exactOptional(),
      light: z
        .object({
          hoursMin: z.number().exactOptional(),
          type: requiredShortTextSchema.exactOptional(),
          preference: clearable(shortTextSchema)
        })
        .exactOptional(),
      propagation: z
        .object({
          methods: boundedRecordSchema(
            camelCaseKeySchema,
            propagationMethodChangesSchema
          ).exactOptional()
        })
        .exactOptional(),
      watering: clearable(
        z.object({
          frequency: requiredShortTextSchema.exactOptional(),
          conditions: clearable(textListSchema)
        })
      ),
      pruning: clearable(listSchema(pruningItemSchema)),
      ecology: clearable(
        z.object({ strategicBenefits: clearable(textListSchema) })
      ),
      resources: clearable(listSchema(resourceItemSchema)),
      notes: clearable(textListSchema)
    })
    .exactOptional(),
  anomalies: clearable(anomaliesSchema)
});

export const updatePlantRequest = {
  params: plantIdParams,
  query: emptyQuery,
  body: updatePlantBody
} satisfies RequestSchemas;

// JSON:API `fields[plants]` and `include=family`, on every plant read.
const plantSelection = {
  fields: fieldsetSchema('plants', PLANT_FIELDS),
  include: includeSchema(PLANT_RELATIONS)
};

export const getPlantByIdRequest = {
  params: plantIdOrSlugParams,
  query: readQuerySchema(plantSelection),
  body: emptyBody
} satisfies RequestSchemas;

export const deletePlantRequest = {
  params: plantIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

// Public sort keys; the repository maps them to the stored paths. The output
// type is checked against what `ListPlants` takes.
const listPlantsQuery = listQuerySchema({
  filter: {
    identity: textField(),
    family: identifierField(),
    genus: exactField(textItem),
    lifeCycle: enumField(LIFECYCLES),
    sowingMethod: enumField(['direct', 'starter']),
    lightType: textField(),
    rootSystem: textField(),
    spacingCm: rangeField(),
    soilPh: rangeField(),
    soilAvailableDepthCm: rangeField(),
    lightHoursMin: rangeField(),
    sowingMonths: listField(monthItem),
    edible: booleanField(),
    toxic: booleanField(),
    bookmarked: booleanField()
  },
  sortableKeys: ['name', 'scientificName'],
  ...plantSelection
}) satisfies z.ZodType<QueryOptions<PlantFilter, PlantField, PlantRelation>>;

export const listPlantsRequest = {
  query: listPlantsQuery,
  body: emptyBody
} satisfies RequestSchemas;
