import type { CultivationLogType } from './CultivationLogType.js';

export const AMOUNT_UNITS = ['g', 'kg', 'ml', 'l'] as const;

export type AmountUnit = (typeof AMOUNT_UNITS)[number];

export const CONCENTRATION_UNITS = ['ml/l', 'g/l'] as const;

export type ConcentrationUnit = (typeof CONCENTRATION_UNITS)[number];

export const FERTILIZATION_METHODS = ['soil', 'foliar', 'fertigation'] as const;

export type FertilizationMethod = (typeof FERTILIZATION_METHODS)[number];

export const PRUNING_KINDS = [
  'formation',
  'maintenance',
  'rejuvenation'
] as const;

export type PruningKind = (typeof PRUNING_KINDS)[number];

export const PRUNING_INTENSITIES = ['low', 'moderate', 'high'] as const;

export type PruningIntensity = (typeof PRUNING_INTENSITIES)[number];

export const TREATMENT_TARGETS = ['pest', 'fungus', 'disease'] as const;

export type TreatmentTarget = (typeof TREATMENT_TARGETS)[number];

export const MULCH_MATERIALS = [
  'straw',
  'leaves',
  'grassClippings',
  'woodChips',
  'compost',
  'cardboard',
  'film',
  'other'
] as const;

export type MulchMaterial = (typeof MULCH_MATERIALS)[number];

export const SOIL_PREPARATION_METHODS = [
  'digging',
  'ploughing',
  'tilling',
  'loosening',
  'raking',
  'other'
] as const;

export type SoilPreparationMethod = (typeof SOIL_PREPARATION_METHODS)[number];

export type MeasuredQuantity<TUnit extends string> = {
  value: number;
  unit: TUnit;
};

export type LoggedProductPrimitives =
  { gardenInputSlug: string } | { name: string };

export type WateringDetails = {
  amountLiters?: number;
};

export type FertilizationDetails = {
  product: LoggedProductPrimitives;
  method: FertilizationMethod;
  amount?: MeasuredQuantity<AmountUnit>;
  concentration?: MeasuredQuantity<ConcentrationUnit>;
};

export type PruningDetails = {
  kind?: PruningKind;
  intensity?: PruningIntensity;
};

export type HarvestDetails = {
  yieldGrams?: number;
};

export type TreatmentDetails = {
  target: TreatmentTarget;
  product: LoggedProductPrimitives;
  amount?: MeasuredQuantity<AmountUnit>;
  concentration?: MeasuredQuantity<ConcentrationUnit>;
  anomalySlug?: string;
};

export type TransplantDetails = {
  fromBedId: string;
  toBedId: string;
};

export type RecoveryDetails = {
  anomalySlug: string;
};

export const HANDOVER_DIRECTIONS = ['departure', 'arrival'] as const;

export type HandoverDirection = (typeof HANDOVER_DIRECTIONS)[number];

export type HandoverDetails = {
  direction: HandoverDirection;
};

export type MulchingDetails = {
  material?: MulchMaterial;
};

export type SoilPreparationDetails = {
  method?: SoilPreparationMethod;
};

export type SeedlingPlantingDetails = {
  nursery?: string;
};

export type NoDetails = Record<string, never>;

export type CultivationLogDetailsByType = {
  watering: WateringDetails;
  fertilization: FertilizationDetails;
  pruning: PruningDetails;
  harvest: HarvestDetails;
  treatment: TreatmentDetails;
  transplant: TransplantDetails;
  recovery: RecoveryDetails;
  handover: HandoverDetails;
  weeding: NoDetails;
  mulching: MulchingDetails;
  staking: NoDetails;
  soilPreparation: SoilPreparationDetails;
  thinning: NoDetails;
  prickingOut: TransplantDetails;
  sowing: NoDetails;
  seedlingPlanting: SeedlingPlantingDetails;
};

export type CultivationLogDetails =
  CultivationLogDetailsByType[CultivationLogType];

export type UncheckedDetails = Readonly<Record<string, unknown>>;
