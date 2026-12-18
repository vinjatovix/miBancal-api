import type { CoordinatesPrimitives } from '../../../../../../shared/domain/value-objects/interfaces/index.js';
import type { BedPosition } from '../../../../Beds/domain/entities/types/BedPosition.js';
import type { BedEnvironment } from '../../../../Beds/domain/valueObjects/BedEnvironment.js';
import type { BedShape } from '../../../../Beds/domain/valueObjects/BedShape.js';
import type { BedType } from '../../../../Beds/domain/valueObjects/BedType.js';
import type { GreenhouseShape } from '../../../../Greenhouses/domain/valueObjects/GreenhouseShape.js';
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
  readonly environment?: BedEnvironment;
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
  readonly environment?: BedEnvironment;
}

export interface GreenhouseSummary {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly shape: GreenhouseShape;
  readonly position: BedPosition | null;
  readonly rotation: number;
  readonly version: number;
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
  readonly greenhouses: readonly GreenhouseSummary[];
}

export interface LocationLayoutResult {
  readonly layout: LocationLayoutView;
  /** `0` when the location has no beds and no greenhouses. */
  readonly digest: number;
}
