import { DomainConflictException } from '../../../../shared/domain/errors/index.js';
import type { ShapeOutline } from '../../../shared/domain/spatial/Figure.js';
import { figureContainsPoint } from '../../../shared/domain/spatial/figureContainsPoint.js';
import type { CropPlacementRule } from './CropPlacementRule.js';

type Point = { x: number; y: number };
type PlacedBatchItem = BatchSpatialItem & { position: Point };
type SpacingBreach = { distance: number; minRequired: number };

const sharesPosition = (first: Point, second: Point): boolean =>
  first.x === second.x && first.y === second.y;

const isOutside = (bed: ShapeOutline, { x, y }: Point): boolean =>
  x < 0 ||
  x > bed.width ||
  y < 0 ||
  y > bed.height ||
  !figureContainsPoint(bed.figure, { x, y });

const formatPoint = ({ x, y }: Point): string => `(${x}, ${y})`;

// Vital circles overlap only when the centers are closer than the sum of the
// two radii; touching at exactly that distance does not collide. A crop with
// no vital space (radius 0, e.g. its plant is missing from the catalog)
// occupies no area and never triggers a collision.
const spacingBreach = (
  first: Point,
  firstRadiusCm: number,
  second: Point,
  secondRadiusCm: number
): SpacingBreach | undefined => {
  if (firstRadiusCm <= 0 || secondRadiusCm <= 0) {
    return undefined;
  }

  const distance = Math.hypot(first.x - second.x, first.y - second.y);
  const minRequired = firstRadiusCm + secondRadiusCm;

  return distance < minRequired ? { distance, minRequired } : undefined;
};

export type ProposedPlacement = {
  position: { x: number; y: number };
  vitalRadiusCm: number;
};

export type ExistingCropSpatial = {
  id: string;
  position?: { x: number; y: number } | undefined;
  vitalRadiusCm: number;
};

export type ValidatePlacementParams = {
  bed: ShapeOutline;
  proposed: ProposedPlacement;
  existingCrops: ExistingCropSpatial[];
  excludeCropId?: string | undefined;
  rule: CropPlacementRule;
};

export type BatchSpatialItem = {
  itemIndex: number;
  id?: string | undefined;
  position?: { x: number; y: number } | undefined;
  vitalRadiusCm: number;
};

export type ValidateBatchPlacementParams = {
  bed: ShapeOutline;
  items: BatchSpatialItem[];
  existingCrops: ExistingCropSpatial[];
  rule: CropPlacementRule;
};

export type ValidateBatchMovementParams = {
  bed: ShapeOutline;
  items: BatchSpatialItem[];
  existingCrops: ExistingCropSpatial[];
  excludeCropIds?: ReadonlySet<string> | string[] | undefined;
  rule: CropPlacementRule;
};

export class CropSpatialService {
  validatePlacement({
    bed,
    proposed,
    existingCrops,
    excludeCropId,
    rule
  }: ValidatePlacementParams): void {
    this.assertWithinBounds(bed, proposed.position, excludeCropId);

    for (const crop of existingCrops) {
      if (crop.id === excludeCropId || !crop.position) {
        continue;
      }
      this.assertNoOverlap(
        proposed,
        { ...crop, position: crop.position },
        rule
      );
    }
  }

  assertCropsInside({
    bed,
    crops
  }: {
    bed: ShapeOutline;
    crops: Pick<ExistingCropSpatial, 'id' | 'position'>[];
  }): void {
    for (const crop of crops) {
      if (crop.position) {
        this.assertWithinBounds(bed, crop.position, crop.id);
      }
    }
  }

  validateBatchPlacement({
    bed,
    items,
    existingCrops,
    rule
  }: ValidateBatchPlacementParams): void {
    this.validateBatchMovement({
      bed,
      items,
      existingCrops,
      rule
    });
  }

  validateBatchMovement({
    bed,
    items,
    existingCrops,
    excludeCropIds,
    rule
  }: ValidateBatchMovementParams): void {
    const placedItems = items.filter(
      (item): item is PlacedBatchItem => item.position !== undefined
    );

    for (const item of placedItems) {
      this.assertBatchItemWithinBounds(bed, item);
    }

    for (let i = 0; i < placedItems.length; i++) {
      for (let j = i + 1; j < placedItems.length; j++) {
        this.assertNoInternalBatchOverlap(
          placedItems[i]!,
          placedItems[j]!,
          rule
        );
      }
    }

    const excludedSet =
      excludeCropIds instanceof Set
        ? excludeCropIds
        : new Set(excludeCropIds ?? []);

    for (const item of placedItems) {
      for (const crop of existingCrops) {
        if (excludedSet.has(crop.id) || !crop.position) {
          continue;
        }
        this.assertNoBatchItemWithExistingOverlap(
          item,
          { ...crop, position: crop.position },
          rule
        );
      }
    }
  }

  private assertBatchItemWithinBounds(
    bed: ShapeOutline,
    item: PlacedBatchItem
  ): void {
    if (isOutside(bed, item.position)) {
      throw new DomainConflictException(
        'Crop position is outside bed boundaries',
        {
          ...this.outsideDetails(bed, item.position),
          itemIndex: String(item.itemIndex),
          ...(item.id ? { cropId: item.id } : {})
        }
      );
    }
  }

  private outsideDetails(
    bed: ShapeOutline,
    position: Point
  ): Record<string, string> {
    return {
      conflictType: 'bounds',
      coordinates: formatPoint(position),
      bedBounds: `${bed.width}x${bed.height}`
    };
  }

  private assertNoInternalBatchOverlap(
    first: PlacedBatchItem,
    second: PlacedBatchItem,
    rule: CropPlacementRule
  ): void {
    const collision = {
      conflictType: 'internal',
      itemIndex: String(first.itemIndex),
      collidingWithIndex: String(second.itemIndex),
      ...(first.id ? { cropId: first.id } : {})
    };

    if (rule === 'onePerPosition') {
      if (sharesPosition(first.position, second.position)) {
        throw new DomainConflictException(
          'Two crops of the batch take the same position',
          { ...collision, ...this.samePositionDetails(first.position) }
        );
      }
      return;
    }

    const breach = spacingBreach(
      first.position,
      first.vitalRadiusCm,
      second.position,
      second.vitalRadiusCm
    );

    if (breach) {
      throw new DomainConflictException(
        'Spatial collision detected within batch',
        { ...collision, ...this.spacingDetails(breach) }
      );
    }
  }

  private assertNoBatchItemWithExistingOverlap(
    item: PlacedBatchItem,
    crop: ExistingCropSpatial & { position: Point },
    rule: CropPlacementRule
  ): void {
    const collision = {
      conflictType: 'existing',
      itemIndex: String(item.itemIndex),
      collidingWithCropId: crop.id,
      ...(item.id ? { cropId: item.id } : {})
    };

    if (rule === 'onePerPosition') {
      if (sharesPosition(item.position, crop.position)) {
        throw new DomainConflictException(
          'A crop of the batch takes the position of an existing crop',
          { ...collision, ...this.samePositionDetails(item.position) }
        );
      }
      return;
    }

    const breach = spacingBreach(
      item.position,
      item.vitalRadiusCm,
      crop.position,
      crop.vitalRadiusCm
    );

    if (breach) {
      throw new DomainConflictException(
        'Spatial collision detected with existing crop',
        { ...collision, ...this.spacingDetails(breach) }
      );
    }
  }

  private samePositionDetails(position: Point): Record<string, string> {
    return { coordinates: formatPoint(position), rule: 'onePerPosition' };
  }

  private spacingDetails({
    distance,
    minRequired
  }: SpacingBreach): Record<string, string> {
    return {
      distance: `${distance.toFixed(2)}cm`,
      minRequired: `${minRequired.toFixed(2)}cm`
    };
  }

  private assertWithinBounds(
    bed: ShapeOutline,
    position: Point,
    cropId?: string
  ): void {
    if (isOutside(bed, position)) {
      throw new DomainConflictException(
        `Crop position ${formatPoint(position)} is outside bed boundaries (${bed.width}x${bed.height})`,
        {
          ...this.outsideDetails(bed, position),
          ...(cropId ? { cropId } : {})
        }
      );
    }
  }

  private assertNoOverlap(
    proposed: ProposedPlacement,
    crop: ExistingCropSpatial & { position: Point },
    rule: CropPlacementRule
  ): void {
    if (rule === 'onePerPosition') {
      if (sharesPosition(proposed.position, crop.position)) {
        throw new DomainConflictException(
          `Crop at ${formatPoint(proposed.position)} takes the position of an existing crop`
        );
      }
      return;
    }

    const breach = spacingBreach(
      proposed.position,
      proposed.vitalRadiusCm,
      crop.position,
      crop.vitalRadiusCm
    );

    if (breach) {
      throw new DomainConflictException(
        `Crop at ${formatPoint(proposed.position)} collides with existing crop at ${formatPoint(crop.position)}: distance ${breach.distance.toFixed(2)}cm is less than the required ${breach.minRequired}cm (sum of vital radii)`
      );
    }
  }
}
