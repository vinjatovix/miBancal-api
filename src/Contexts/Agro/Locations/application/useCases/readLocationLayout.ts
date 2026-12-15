import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedPosition } from '../../../Beds/domain/entities/types/BedPosition.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import { bedEntryDayOf } from '../../../PlantInstances/domain/bedEntryDay.js';
import type {
  PlantInstanceOutline,
  PlantInstanceRepository
} from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { Location } from '../../domain/entities/Location.js';
import type { LocationRepository } from '../../domain/repositories/interfaces/LocationRepository.js';
import { layoutDigest } from './layoutDigest.js';
import type {
  LayoutCrop,
  LocationCanvasSummary,
  LocationLayoutResult,
  PlacedBedSummary,
  UnplacedBedSummary
} from './types/LocationLayoutDto.js';

type PlacedBed = Bed & { readonly position: BedPosition };

const isPlaced = (bed: Bed): bed is PlacedBed => bed.position !== undefined;

const bedTypeOf = (bed: Bed): Pick<PlacedBedSummary, 'bedType'> =>
  bed.bedType === undefined ? {} : { bedType: bed.bedType };

const netOrientationOf = (location: Location, bed: Bed): number => {
  if (location.northAngle !== undefined && bed.rotation !== undefined) {
    return (location.northAngle + bed.rotation) % 360;
  }
  return bed.netOrientation ?? bed.rotation ?? 0;
};

const toLayoutCrop = (outline: PlantInstanceOutline): LayoutCrop => {
  const { id, plantId, position, growthStatus, version, seedLotId, holeId } =
    outline;

  return {
    id,
    plantId,
    ...(position && { position }),
    growthStatus,
    version,
    enteredAt: bedEntryDayOf(outline),
    ...(seedLotId !== undefined && { seedLotId }),
    ...(holeId !== undefined && { holeId })
  };
};

const groupOutlinesByBed = (
  outlines: readonly PlantInstanceOutline[]
): Map<string, LayoutCrop[]> => {
  const groups = new Map<string, LayoutCrop[]>();
  for (const outline of outlines) {
    const group = groups.get(outline.bedId) ?? [];
    group.push(toLayoutCrop(outline));
    groups.set(outline.bedId, group);
  }
  return groups;
};

const toPlacedSummary = (
  location: Location,
  bed: PlacedBed,
  crops: readonly LayoutCrop[]
): PlacedBedSummary => ({
  id: bed.id,
  name: bed.name.value,
  width: bed.width.value,
  height: bed.height.value,
  shape: bed.shape,
  position: bed.position,
  rotation: bed.rotation ?? 0,
  netOrientation: netOrientationOf(location, bed),
  ...bedTypeOf(bed),
  crops
});

const toUnplacedSummary = (bed: Bed): UnplacedBedSummary => ({
  id: bed.id,
  name: bed.name.value,
  width: bed.width.value,
  height: bed.height.value,
  shape: bed.shape,
  position: null,
  rotation: 0,
  ...bedTypeOf(bed)
});

const toCanvasSummary = (location: Location): LocationCanvasSummary => ({
  id: location.id,
  name: location.name,
  ...(location.northAngle !== undefined && {
    northAngle: location.northAngle
  }),
  version: location.version
});

export type ReadLocationLayoutDependencies = {
  locationRepository: LocationRepository;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
};

export async function readLocationLayout(
  dependencies: ReadLocationLayoutDependencies,
  locationId: string,
  userId: string
): Promise<LocationLayoutResult> {
  const location = ensureFound(
    await dependencies.locationRepository.findOwnedActiveById(
      locationId,
      userId
    ),
    'Location',
    locationId
  );

  const allBeds = await dependencies.bedRepository.findByUserId(userId, {
    locationId
  });
  const placedBeds = allBeds.filter(isPlaced);
  const outlines =
    placedBeds.length === 0
      ? []
      : await dependencies.plantInstanceRepository.findActiveOutlinesByBedIds(
          placedBeds.map((bed) => bed.id),
          userId
        );
  const cropsByBed = groupOutlinesByBed(outlines);

  return {
    layout: {
      location: toCanvasSummary(location),
      placedBeds: placedBeds.map((bed) =>
        toPlacedSummary(location, bed, cropsByBed.get(bed.id) ?? [])
      ),
      unplacedBeds: allBeds
        .filter((bed) => !isPlaced(bed))
        .map(toUnplacedSummary)
    },
    digest: layoutDigest(allBeds, outlines)
  };
}
