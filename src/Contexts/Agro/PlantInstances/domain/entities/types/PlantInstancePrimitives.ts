import type { CoordinatesPrimitives } from '../../../../../../shared/domain/value-objects/interfaces/index.js';
import type { MetadataPrimitives } from '../../../../../shared/domain/MetadataPrimitives.js';
import type {
  ArrivalPrimitives,
  BoughtSeedlingPrimitives
} from '../../value-objects/index.js';
import type { TransplantRecordPrimitives } from '../TransplantRecord.js';
import type { CropEndReason } from './CropEndReason.js';
import type { CropGrowthStatus } from './CropGrowthStatus.js';
import type { PlantInstanceLifecycleStatus } from './PlantLifecycleStatus.js';

export type PlantInstancePrimitives = {
  id: string;
  userId: string;
  bedId: string;
  plantId: string;
  position?: CoordinatesPrimitives | undefined;
  growthStatus: CropGrowthStatus;
  instanceStatus: PlantInstanceLifecycleStatus;
  sownAt: string;
  boughtSeedling?: BoughtSeedlingPrimitives | undefined;
  arrival?: ArrivalPrimitives | undefined;
  sownHere?: true | undefined;
  seedLotId?: string | undefined;
  holeId?: string | undefined;
  germinatedAt?: string | undefined;
  transplantedAt?: string | undefined;
  transplants?: TransplantRecordPrimitives[] | undefined;
  removedAt?: string | undefined;
  endReason?: CropEndReason | undefined;
  endedAt?: string | undefined;
  variety?: string | undefined;
  notes?: string | undefined;
  metadata: MetadataPrimitives;
  version: number;
};
