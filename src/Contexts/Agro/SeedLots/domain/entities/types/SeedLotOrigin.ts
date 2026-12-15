export const SEED_LOT_ORIGINS = ['purchased', 'own', 'exchange'] as const;

export type SeedLotOrigin = (typeof SEED_LOT_ORIGINS)[number];

export const isSeedLotOrigin = (value: string): value is SeedLotOrigin =>
  (SEED_LOT_ORIGINS as readonly string[]).includes(value);
