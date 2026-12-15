import type { CreateSeedLotInput } from '../../application/useCases/interfaces/CreateSeedLotInput.js';
import type { UpdateSeedLotInput } from '../../application/useCases/interfaces/UpdateSeedLotInput.js';
import type { SeedLot } from '../../domain/entities/SeedLot.js';
import type { SeedLotChanges } from '../../domain/entities/types/SeedLotChanges.js';

export interface SeedLotInputMapper {
  fromCreateInputToDomain(input: CreateSeedLotInput, user: string): SeedLot;
  toChanges(input: UpdateSeedLotInput): SeedLotChanges;
}
