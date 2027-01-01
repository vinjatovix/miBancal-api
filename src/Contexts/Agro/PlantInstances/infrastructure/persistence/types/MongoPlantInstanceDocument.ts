import type { Binary, UUID } from 'mongodb';
import type { MetadataPrimitives } from '../../../../../shared/domain/MetadataPrimitives.js';
import type {
  CropEndReason,
  CropGrowthStatus,
  PlantInstanceLifecycleStatus
} from '../../../domain/entities/types/index.js';
import type { MongoTransplantRecord } from '../mongoTransplantRecord.js';

export type MongoPlantInstanceDocument = {
  _id: Binary | UUID | string;
  userId: Binary | UUID | string;
  bedId: Binary | UUID | string;
  plantId: Binary | UUID | string;
  position?: {
    x: number;
    y: number;
  };
  growthStatus: CropGrowthStatus;
  instanceStatus: PlantInstanceLifecycleStatus;
  sownAt: string;
  boughtSeedling?: {
    plantedAt: string;
    sownAtEstimated?: true;
    nursery?: string;
  };
  arrival?: {
    arrivedAt: string;
    sownAtEstimated?: true;
  };
  sownHere?: true;
  seedLotId?: Binary | UUID | string;
  holeId?: string;
  germinatedAt?: string;
  transplantedAt?: string;
  transplants?: MongoTransplantRecord[];
  removedAt?: string;
  endReason?: CropEndReason;
  endedAt?: string;
  variety?: string;
  notes?: string;
  metadata: MetadataPrimitives;
  version: number;
};
