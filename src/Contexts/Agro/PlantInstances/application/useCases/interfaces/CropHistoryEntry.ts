import type { DayRange } from '../../../../../../shared/domain/query/interfaces/DayRange.js';
import type { PaginationParams } from '../../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { CoordinatesPrimitives } from '../../../../../../shared/domain/value-objects/interfaces/index.js';
import type {
  CropGrowthStatus,
  StayEndReason
} from '../../../domain/entities/types/index.js';

/** One ended stay of a crop in a bed; days are `YYYY-MM-DD`. */
export type CropHistoryEntry = {
  readonly plantInstanceId: string;
  readonly bedId: string;
  readonly plantId: string;
  readonly familyId?: string;
  readonly genus?: string;
  readonly spacingCm?: { readonly min: number; readonly max: number };
  readonly position?: CoordinatesPrimitives;
  readonly seedLotId?: string;
  readonly holeId?: string;
  readonly sownAt: string;
  readonly enteredAt: string;
  readonly endedAt?: string;
  readonly removedAt?: string;
  readonly endReason?: StayEndReason;
  readonly growthStatus: CropGrowthStatus;
};

export type CropHistoryQuery = {
  readonly bedIds: readonly string[];
  readonly occupiedOn?: DayRange;
  readonly endReasons?: readonly StayEndReason[] | undefined;
  readonly order: 'asc' | 'desc';
  readonly pagination: PaginationParams;
};
