import type { SeedLotOrigin } from '../../../domain/entities/types/SeedLotOrigin.js';

export type UpdateSeedLotInput = {
  id: string;
  userId: string;
  variety?: string | null | undefined;
  origin?: SeedLotOrigin | undefined;
  supplier?: string | null | undefined;
  purchasedAt?: string | null | undefined;
  harvestedAt?: string | null | undefined;
  expiresAt?: string | null | undefined;
  season?: string | null | undefined;
  notes?: string | null | undefined;
};
