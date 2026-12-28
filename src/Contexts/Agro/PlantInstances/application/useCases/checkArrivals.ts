import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import type { PlantRepository } from '../../../Plants/domain/repositories/interfaces/PlantRepository.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import { placementRuleFor } from '../../domain/services/CropPlacementRule.js';
import type {
  BatchSpatialItem,
  CropSpatialService
} from '../../domain/services/CropSpatialService.js';
import { loadPlacedNeighbors } from './loadPlacedNeighbors.js';

export type ArrivingCrop = {
  /** Its place in the request, which names it in a conflict. */
  readonly index: number;
  readonly id: string;
  readonly plantId: PlantId;
  readonly target: Bed;
  readonly position?: { x: number; y: number } | undefined;
};

export type CheckArrivalsDependencies = {
  plantRepository: PlantRepository;
  plantInstanceRepository: PlantInstanceRepository;
  cropSpatialService: CropSpatialService;
};

type TargetGroup = { target: Bed; arrivals: ArrivingCrop[] };

const groupByTarget = (arrivals: readonly ArrivingCrop[]): TargetGroup[] => {
  const groups = new Map<string, TargetGroup>();
  for (const arrival of arrivals) {
    const group = groups.get(arrival.target.id) ?? {
      target: arrival.target,
      arrivals: []
    };
    group.arrivals.push(arrival);
    groups.set(arrival.target.id, group);
  }

  return [...groups.values()];
};

const spatialItemOf = (
  { index, id, plantId, position }: ArrivingCrop,
  vitalRadii: ReadonlyMap<string, number>
): BatchSpatialItem => ({
  itemIndex: index,
  id,
  position,
  vitalRadiusCm: vitalRadii.get(plantId) ?? 0
});

const vitalRadiiOf = async (
  plantRepository: PlantRepository,
  arrivals: readonly ArrivingCrop[]
): Promise<Map<string, number>> => {
  const plantIds = [...new Set(arrivals.map(({ plantId }) => plantId))];
  const plants = await plantRepository.findByIds(plantIds);

  return new Map(
    plants.map((plant) => [plant.id, plant.traits.spacingCm.min / 2])
  );
};

/** Refuses crops that do not fit in the beds where they arrive. */
export const checkArrivals = async (
  arrivals: readonly ArrivingCrop[],
  leavingCropIds: ReadonlySet<string>,
  {
    plantRepository,
    plantInstanceRepository,
    cropSpatialService
  }: CheckArrivalsDependencies
): Promise<void> => {
  const positioned = groupByTarget(arrivals).filter((group) =>
    group.arrivals.some(({ position }) => position !== undefined)
  );
  if (positioned.length === 0) return;

  const vitalRadii = await vitalRadiiOf(
    plantRepository,
    positioned.flatMap((group) => group.arrivals)
  );
  const neighbours = await Promise.all(
    positioned.map(({ target }) =>
      loadPlacedNeighbors(plantInstanceRepository, plantRepository, {
        bedId: target.id,
        userId: target.userId
      })
    )
  );

  positioned.forEach(({ target, arrivals: group }, groupIndex) => {
    cropSpatialService.validateBatchMovement({
      bed: target.outline,
      items: group.map((arrival) => spatialItemOf(arrival, vitalRadii)),
      existingCrops: neighbours[groupIndex] ?? [],
      excludeCropIds: leavingCropIds,
      rule: placementRuleFor(target.bedType)
    });
  });
};
