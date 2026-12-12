import type { Binary, UUID } from 'mongodb';

import type { SeedLotPrimitives } from '../../../domain/entities/types/SeedLotPrimitives.js';

export type MongoSeedLotDocument = {
  _id: string | Binary | UUID;
  userId: string | Binary | UUID;
  plantId: string | Binary | UUID;
  variety?: string;
  origin: SeedLotPrimitives['origin'];
  supplier?: string;
  purchasedAt?: string;
  harvestedAt?: string;
  expiresAt?: string;
  season?: string;
  notes?: string;
  status: SeedLotPrimitives['status'];
  deletedAt?: string;
  metadata: SeedLotPrimitives['metadata'];
  version: number;
};
