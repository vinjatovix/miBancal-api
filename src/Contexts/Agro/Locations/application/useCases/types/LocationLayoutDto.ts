import type { CoordinatesPrimitives } from '../../../../../../shared/domain/value-objects/interfaces/index.js';
import type { BedPosition } from '../../../../Beds/domain/entities/types/BedPosition.js';
import type { BedShape } from '../../../../Beds/domain/valueObjects/BedShape.js';
import type { BedType } from '../../../../Beds/domain/valueObjects/BedType.js';
import type { CropGrowthStatus } from '../../../../PlantInstances/domain/entities/types/CropGrowthStatus.js';

export interface LayoutCrop {
  readonly id: string;
  readonly plantId: string;
  readonly position?: CoordinatesPrimitives;
  readonly growthStatus: CropGrowthStatus;
  readonly version: number;
  readonly enteredAt: string;
  readonly seedLotId?: string;
  readonly holeId?: string;
}

export interface PlacedBedSummary {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly shape: BedShape;
  readonly position: BedPosition;
  readonly rotation: number;
  readonly netOrientation: number;
  readonly bedType?: BedType;
  readonly crops: readonly LayoutCrop[];
}

export interface UnplacedBedSummary {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly shape: BedShape;
  readonly position: null;
  readonly rotation: 0;
  readonly bedType?: BedType;
}

export interface LocationCanvasSummary {
  readonly id: string;
  readonly name: string;
  readonly northAngle?: number | undefined;
  readonly version: number;
}

export interface LocationLayoutView {
  readonly location: LocationCanvasSummary;
  readonly placedBeds: readonly PlacedBedSummary[];
  readonly unplacedBeds: readonly UnplacedBedSummary[];
}

export interface LocationLayoutResult {
  readonly layout: LocationLayoutView;
  /** `0` when the location has no beds. */
  readonly digest: number;
}
