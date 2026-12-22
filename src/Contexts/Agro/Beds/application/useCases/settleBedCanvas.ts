import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { GreenhouseRepository } from '../../../Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import {
  assertEnvironmentInside,
  canvasConflicts
} from '../../../Locations/domain/services/canvasConflicts.js';
import {
  placeAmongGreenhouses,
  placedWalls
} from '../../../Locations/domain/services/canvasRules.js';
import type { Bed } from '../../domain/entities/Bed.js';
import type { BedChanges } from '../../domain/entities/types/BedChanges.js';
import type { BedPosition } from '../../domain/entities/types/BedPosition.js';
import type { BedPrimitives } from '../../domain/entities/types/BedPrimitives.js';
import type { BedRepository } from '../../domain/repositories/interfaces/BedRepository.js';
import { BedFootprint } from '../../domain/services/spatial/BedFootprint.js';
import { bedDomainMapper } from '../../mappers/bedDomainMapper.js';

export type BedCanvasDependencies = {
  bedRepository: BedRepository;
  locationRepository: LocationRepository;
  greenhouseRepository: GreenhouseRepository;
};

export type BedCanvasRequest = {
  readonly before: BedPrimitives;
  readonly changes: BedChanges;
  readonly userId: string;
  readonly actor: string;
  readonly at: Date;
};

export const hasOutlineChanged = (
  before: BedPrimitives,
  after: BedPrimitives
): boolean =>
  before.shape.kind !== after.shape.kind ||
  before.width !== after.width ||
  before.height !== after.height;

type CanvasEdit = {
  readonly position: BedPosition | undefined;
  readonly rotation: number;
  readonly requestsPlacement: boolean;
  readonly moves: boolean;
};

// `null` unplaces; only a rotation sent for an unplaced bed has no position.
const assertPlaceable = (position: BedPosition | null | undefined): void => {
  if (position === undefined) {
    throw new InvalidArgumentException(
      'Position must be provided when setting rotation for unplaced bed'
    );
  }
};

const movedCanvas = (before: BedPrimitives, bed: Bed): boolean =>
  (before.locationId ?? null) !== bed.locationId;

const editOf = (
  bed: Bed,
  { before, changes }: BedCanvasRequest
): CanvasEdit => {
  const requestsPlacement =
    changes.position !== undefined || changes.rotation !== undefined;
  const position =
    changes.position === undefined ? bed.position : changes.position;

  if (requestsPlacement) assertPlaceable(position);

  return {
    position: position ?? undefined,
    rotation: changes.rotation ?? bed.rotation ?? 0,
    requestsPlacement,
    moves:
      requestsPlacement ||
      hasOutlineChanged(before, bedDomainMapper.toPrimitives(bed)) ||
      movedCanvas(before, bed)
  };
};

const assertNoBedOverlap = async (
  bedRepository: BedRepository,
  bed: Bed,
  { position, rotation }: { position: BedPosition; rotation: number },
  userId: string
): Promise<void> => {
  const siblings = await bedRepository.findByUserId(userId, {
    locationId: bed.locationId!
  });
  const placedSiblings = siblings.flatMap((sibling) =>
    sibling.id !== bed.id && sibling.position
      ? [
          {
            id: sibling.id,
            figure: sibling.footprintAt(sibling.position, sibling.rotation ?? 0)
          }
        ]
      : []
  );
  const collision = BedFootprint.firstOverlap(
    bed.footprintAt(position, rotation),
    placedSiblings
  );

  if (collision) {
    throw canvasConflicts.bedOverlap({ bedId: collision.id });
  }
};

const settleAmongGreenhouses = async (
  greenhouseRepository: GreenhouseRepository,
  bed: Bed,
  { position, rotation }: { position: BedPosition; rotation: number },
  { changes, userId, actor, at, before }: BedCanvasRequest
): Promise<void> => {
  const walls = placedWalls(
    await greenhouseRepository.findActiveByLocation(bed.locationId!, userId)
  );
  const placement = placeAmongGreenhouses(
    bed.footprintAt(position, rotation),
    walls
  );

  if (placement.kind === 'crossing') {
    throw canvasConflicts.structureBoundary({
      bedId: bed.id,
      greenhouseId: placement.greenhouseId
    });
  }
  if (placement.kind === 'inside') {
    assertEnvironmentInside(
      changes.classification.environment,
      placement.greenhouseId
    );
    bed.enterGreenhouse(actor, at);
  } else if (
    placement.kind === 'outside' &&
    before.locationId !== null &&
    before.locationId !== bed.locationId
  ) {
    bed.leaveGreenhouse(actor, at);
  }
};

// Unplacing needs no check, so a location that is gone does not block it.
const lockedLocation = async (
  locationRepository: LocationRepository,
  bed: Bed,
  { position, moves }: CanvasEdit,
  { changes, userId }: BedCanvasRequest
): Promise<Location | undefined> => {
  const locationId = bed.locationId;
  const concerned = moves || changes.classification.environment !== undefined;
  if (locationId === null || !concerned) return undefined;

  const location = await locationRepository.findOwnedActiveById(
    locationId,
    userId
  );
  if (position === undefined) return location ?? undefined;

  return ensureFound(location, 'Location', locationId);
};

const checkPlacement = async (
  { bedRepository, greenhouseRepository }: BedCanvasDependencies,
  bed: Bed,
  { position, rotation, moves }: CanvasEdit,
  request: BedCanvasRequest
): Promise<void> => {
  if (bed.locationId === null || position === undefined) return;

  if (moves) {
    await assertNoBedOverlap(
      bedRepository,
      bed,
      { position, rotation },
      request.userId
    );
  }
  await settleAmongGreenhouses(
    greenhouseRepository,
    bed,
    { position, rotation },
    request
  );
};

const applyPlacement = (
  bed: Bed,
  { position, rotation, requestsPlacement }: CanvasEdit,
  northAngle: number | undefined,
  { actor, at, before }: BedCanvasRequest
): void => {
  if (!requestsPlacement) return;

  if (position === undefined) {
    bed.unplace(actor, at);
    if (before.locationId !== null && before.locationId !== bed.locationId) {
      bed.leaveGreenhouse(actor, at);
    }
  } else {
    bed.place(position, rotation, northAngle, actor, at);
  }
};

export const settleBedCanvas = async (
  dependencies: BedCanvasDependencies,
  bed: Bed,
  request: BedCanvasRequest
): Promise<Location | undefined> => {
  const edit = editOf(bed, request);
  const location = await lockedLocation(
    dependencies.locationRepository,
    bed,
    edit,
    request
  );

  if (location) await checkPlacement(dependencies, bed, edit, request);
  applyPlacement(bed, edit, location?.northAngle, request);

  const environmentMoved =
    bed.position !== undefined &&
    bed.environment !== request.before.environment;

  return edit.moves || environmentMoved ? location : undefined;
};
