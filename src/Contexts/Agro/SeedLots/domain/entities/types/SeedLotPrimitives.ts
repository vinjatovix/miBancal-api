import type { MetadataPrimitives } from '../../../../../shared/domain/MetadataPrimitives.js';
import type { SeedLotOrigin } from './SeedLotOrigin.js';
import type { SeedLotStatus } from './SeedLotStatus.js';

export type SeedLotPrimitives = {
  id: string;
  userId: string;
  plantId: string;
  variety?: string;
  origin: SeedLotOrigin;
  supplier?: string;
  purchasedAt?: string;
  harvestedAt?: string;
  expiresAt?: string;
  season?: string;
  notes?: string;
  status: SeedLotStatus;
  deletedAt?: string;
  metadata: MetadataPrimitives;
  version: number;
};
