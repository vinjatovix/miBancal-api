import type { SeedLotOrigin } from '../../../domain/entities/types/SeedLotOrigin.js';

export type CreateSeedLotInput = {
  id: string;
  userId: string;
  plantId: string;
  variety?: string | undefined;
  origin: SeedLotOrigin;
  supplier?: string | undefined;
  purchasedAt?: string | undefined;
  harvestedAt?: string | undefined;
  expiresAt?: string | undefined;
  season?: string | undefined;
  notes?: string | undefined;
};
