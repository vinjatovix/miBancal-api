import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { DomainNotFoundException } from '../../../../shared/domain/errors/index.js';
import type { BedId } from '../../../Beds/domain/BedId.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { PlantInstance } from '../../../PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { SeedLot } from '../../../SeedLots/domain/entities/SeedLot.js';
import type { SeedLotRepository } from '../../../SeedLots/domain/repositories/interfaces/SeedLotRepository.js';
import {
  idsAt,
  indexesWhere,
  keyedByIndex
} from '../../../shared/domain/cropSet.js';
import {
  LOCATION_PERMISSIONS,
  type LocationPermission
} from '../../domain/entities/LocationAccess.js';
import {
  type BedReach,
  type GardenReach,
  sharesLocation
} from '../../domain/GardenReach.js';
import type { LocationAccessRepository } from '../../domain/repositories/interfaces/LocationAccessRepository.js';

export type GardenPermission = {
  readonly ownerId: string;
  readonly permission: LocationPermission;
};

/** A record that the user can open, with the owner whose queries reach its content. */
export type Opened<TRecord> = GardenPermission & {
  readonly record: TRecord;
};

/** Work on a crop, as whoever reports it tells it. */
export type WorkOnCrop = {
  readonly cropId: string;
  /** Beds that the request names; each one has to be open to the user. */
  readonly namedBedIds: readonly string[];
  /** The bed where the work was done; it throws when the crop was in none. */
  readonly bedOf: (crop: PlantInstance) => BedId;
};

export type WorkedCrop = {
  readonly ownerId: string;
  readonly crop: PlantInstance;
  readonly bedId: BedId;
  /** In any state. `null` only for an owner whose bed is no longer stored. */
  readonly bed: Nullable<Bed>;
};

export type GardenAccessDependencies = {
  locationAccessRepository: LocationAccessRepository;
  locationRepository: LocationRepository;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  seedLotRepository: SeedLotRepository;
};

type OwnedRecord = { readonly id: string; readonly userId: string };

const placeKey = (locationId: string, ownerId: string): string =>
  `${locationId}/${ownerId}`;

const idsByOwner = <TRecord>(
  records: readonly TRecord[],
  ownerOf: (record: TRecord) => string,
  idOf: (record: TRecord) => string
): Array<[ownerId: string, ids: string[]]> => {
  const grouped = new Map<string, string[]>();

  for (const record of records) {
    const ownerId = ownerOf(record);
    const ids = grouped.get(ownerId) ?? [];
    ids.push(idOf(record));
    grouped.set(ownerId, ids);
  }

  return [...grouped];
};

const opened = <TRecord extends OwnedRecord>(
  record: TRecord,
  permission: LocationPermission
): Opened<TRecord> => ({ record, ownerId: record.userId, permission });

const isOpenBed = (bed: Bed, userId: string, reach: GardenReach): boolean =>
  bed.userId === userId || sharesLocation(reach, bed.userId, bed.locationId);

const bedsOfWork = (crop: PlantInstance, day: CalendarDate): BedId[] => {
  const bedOfThatDay = crop.bedOn(day);

  return bedOfThatDay === undefined ? [crop.bedId] : [crop.bedId, bedOfThatDay];
};

const everyFound = (
  requested: readonly string[],
  found: readonly PlantInstance[]
): PlantInstance[] => {
  const byId = new Map<string, PlantInstance>(
    found.map((crop) => [crop.id, crop])
  );
  const missing = indexesWhere(requested, (id) => !byId.has(id));

  if (missing.length > 0) {
    throw new DomainNotFoundException(
      `Crops not found: ${idsAt(requested, missing)}`,
      keyedByIndex(missing, 'not found')
    );
  }

  return requested.flatMap((id) => byId.get(id) ?? []);
};

/**
 * The one rule that decides who can open a garden record. An owner id it
 * answers is safe only for what is reached from that record: every other id of
 * a request has to be opened on its own.
 */
export class GardenAccess {
  private readonly accesses: LocationAccessRepository;
  private readonly locations: LocationRepository;
  private readonly beds: BedRepository;
  private readonly crops: PlantInstanceRepository;
  private readonly seedLots: SeedLotRepository;

  constructor({
    locationAccessRepository,
    locationRepository,
    bedRepository,
    plantInstanceRepository,
    seedLotRepository
  }: GardenAccessDependencies) {
    this.accesses = locationAccessRepository;
    this.locations = locationRepository;
    this.beds = bedRepository;
    this.crops = plantInstanceRepository;
    this.seedLots = seedLotRepository;
  }

  async openLocation(id: string, userId: string): Promise<Opened<Location>> {
    return this.open('Location', id, userId, {
      record: await this.locations.findActiveOfAnyOwnerById(id),
      isEditor: ({ id: locationId, userId: ownerId }) =>
        this.edits(userId, locationId, ownerId)
    });
  }

  async openBed(id: string, userId: string): Promise<Opened<Bed>> {
    return this.open('Bed', id, userId, {
      record: await this.beds.findActiveOfAnyOwnerById(id),
      isEditor: ({ locationId, userId: ownerId }) =>
        this.edits(userId, locationId, ownerId)
    });
  }

  async openCrop(id: string, userId: string): Promise<Opened<PlantInstance>> {
    return this.open('PlantInstance', id, userId, {
      record: await this.crops.findActiveOfAnyOwnerById(id),
      isEditor: async ({ bedId, userId: ownerId }) => {
        const bed = await this.beds.findActiveOfAnyOwnerById(bedId);

        return this.edits(userId, bed?.locationId ?? null, ownerId);
      }
    });
  }

  /** An editor opens every live lot of the owner, to choose what to sow. */
  async openSeedLot(id: string, userId: string): Promise<Opened<SeedLot>> {
    return this.open('SeedLot', id, userId, {
      record: await this.seedLots.findActiveOfAnyOwnerById(id),
      isEditor: ({ userId: ownerId }) =>
        this.accesses.hasAccessToAnyLocationOf(userId, ownerId)
    });
  }

  /** The locations that the user cannot open are left out. */
  async openLocations(
    ids: readonly string[],
    userId: string
  ): Promise<Opened<Location>[]> {
    return this.openAll(
      await this.locations.findActiveOfAnyOwnerByIds(ids),
      userId,
      ({ id }) => id
    );
  }

  /** The beds that the user cannot open are left out. */
  async openBeds(
    ids: readonly string[],
    userId: string
  ): Promise<Opened<Bed>[]> {
    return this.openAll(
      await this.beds.findActiveOfAnyOwnerByIds(ids),
      userId,
      ({ locationId }) => locationId
    );
  }

  /** The crops that the user cannot open are left out. */
  async openCrops(
    ids: readonly string[],
    userId: string
  ): Promise<Opened<PlantInstance>[]> {
    const crops = await this.crops.findActiveOfAnyOwnerByIds(ids);
    const foreignBedIds = new Set(
      crops.filter((crop) => crop.userId !== userId).map(({ bedId }) => bedId)
    );
    const beds =
      foreignBedIds.size === 0
        ? []
        : await this.beds.findActiveOfAnyOwnerByIds([...foreignBedIds]);
    const locationOfBed = new Map<string, string | null>(
      beds.map((bed) => [bed.id, bed.locationId])
    );

    return this.openAll(
      crops,
      userId,
      ({ bedId }) => locationOfBed.get(bedId) ?? null
    );
  }

  /** The scope of a list that mixes owners, read again on every request. */
  async reachOf(
    userId: string,
    permissions: readonly LocationPermission[] = LOCATION_PERMISSIONS
  ): Promise<GardenReach> {
    const accesses = permissions.includes('editor')
      ? await this.accesses.findAllByEditor(userId)
      : [];

    return {
      ...(permissions.includes('owner') && { ownerId: userId }),
      shared: idsByOwner(
        accesses,
        ({ ownerId }) => ownerId,
        ({ locationId }) => locationId
      ).map(([ownerId, locationIds]) => ({ ownerId, locationIds }))
    };
  }

  /** The same scope as `reachOf`, by the active beds of the shared locations. */
  async bedReachOf(
    userId: string,
    permissions?: readonly LocationPermission[]
  ): Promise<BedReach> {
    const { shared, ...own } = await this.reachOf(userId, permissions);
    const beds =
      shared.length === 0
        ? []
        : await this.beds.findActiveRefsBySharedLocations(shared);

    return {
      ...own,
      sharedBeds: idsByOwner(
        beds,
        ({ ownerId }) => ownerId,
        ({ id }) => id
      ).map(([ownerId, bedIds]) => ({ ownerId, bedIds }))
    };
  }

  /**
   * Opens a crop in any status, and the bed in any state, to record past work.
   * An editor needs an access to the place where the crop is now, or last
   * stood, before the day of the work is looked at.
   */
  async openWorkedCrop(work: WorkOnCrop, userId: string): Promise<WorkedCrop> {
    const crop = ensureFound(
      await this.crops.findOfAnyOwnerById(work.cropId),
      'PlantInstance',
      work.cropId
    );

    return crop.userId === userId
      ? this.openOwnWorkedCrop(work, crop)
      : this.openSharedWorkedCrop(work, crop, userId);
  }

  /**
   * Opens a set of crops by the rule of `openWorkedCrop`, in the order asked
   * for. A crop that was in no bed that day is not refused here: only what is
   * missing or closed is, all of it at once.
   */
  async openWorkedCrops(
    cropIds: readonly string[],
    day: CalendarDate,
    userId: string
  ): Promise<PlantInstance[]> {
    const stored = await this.crops.findOfAnyOwnerByIds(cropIds);
    const foreign = stored.filter((crop) => crop.userId !== userId);
    const openBedIds =
      foreign.length === 0
        ? new Set<string>()
        : await this.openBedIdsOfWork(foreign, day, userId);

    return everyFound(
      cropIds,
      stored.filter(
        (crop) =>
          crop.userId === userId ||
          bedsOfWork(crop, day).every((bedId) => openBedIds.has(bedId))
      )
    );
  }

  /**
   * The location where each bed is now, deleted ones included; a bed without
   * location is left out. Only for beds of items that the user can already see.
   */
  async locationsOfBeds(
    bedIds: readonly string[]
  ): Promise<ReadonlyMap<string, string>> {
    const beds = await this.beds.findOfAnyOwnerByIds(bedIds);

    return new Map(
      beds.flatMap(({ id, locationId }) =>
        locationId === null ? [] : [[id, locationId]]
      )
    );
  }

  /**
   * The ids of the crops that are, or last stood, in a place that the user can
   * open. Crops in any status and beds in any state count, so that finished
   * work can be judged. The crops of another owner are left out, and so are
   * those no longer stored.
   */
  async cropsInOpenPlaces(
    cropIds: readonly string[],
    ownerId: string,
    userId: string
  ): Promise<ReadonlySet<string>> {
    const stored = await this.crops.findOfAnyOwnerByIds(cropIds);
    const crops = stored.filter((crop) => crop.userId === ownerId);
    const openBedIds =
      ownerId === userId || crops.length === 0
        ? null
        : await this.openBedIdsAmong(crops, ownerId, userId);

    return new Set<string>(
      crops
        .filter(({ bedId }) => openBedIds === null || openBedIds.has(bedId))
        .map(({ id }) => id)
    );
  }

  private async openBedIdsAmong(
    crops: readonly PlantInstance[],
    ownerId: string,
    userId: string
  ): Promise<ReadonlySet<string>> {
    const beds = await this.beds.findOfAnyOwnerByIds([
      ...new Set(crops.map(({ bedId }) => bedId))
    ]);
    const openBeds = await this.openAll(
      beds,
      userId,
      ({ locationId }) => locationId
    );

    return new Set<string>(
      openBeds
        .filter((bed) => bed.ownerId === ownerId)
        .map(({ record }) => record.id)
    );
  }

  private async openBedIdsOfWork(
    crops: readonly PlantInstance[],
    day: CalendarDate,
    userId: string
  ): Promise<ReadonlySet<string>> {
    const reach = await this.reachOf(userId);
    const beds = await this.beds.findOfAnyOwnerByIds([
      ...new Set(crops.flatMap((crop) => bedsOfWork(crop, day)))
    ]);

    return new Set<string>(
      beds.filter((bed) => isOpenBed(bed, userId, reach)).map(({ id }) => id)
    );
  }

  private async openOwnWorkedCrop(
    { bedOf }: WorkOnCrop,
    crop: PlantInstance
  ): Promise<WorkedCrop> {
    const ownerId = crop.userId;
    const bedId = bedOf(crop);
    const [bed] = await this.beds.findOwnedByIds([bedId], ownerId);

    return { ownerId, crop, bedId, bed: bed ?? null };
  }

  private async openSharedWorkedCrop(
    { namedBedIds, bedOf }: WorkOnCrop,
    crop: PlantInstance,
    userId: string
  ): Promise<WorkedCrop> {
    const ownerId = crop.userId;
    const reach = await this.reachOf(userId);
    const known = await this.beds.findOfAnyOwnerByIds([
      crop.bedId,
      ...namedBedIds
    ]);
    const openBedAmong = (beds: readonly Bed[], id: string): Nullable<Bed> =>
      beds.find((bed) => bed.id === id && isOpenBed(bed, userId, reach)) ??
      null;

    ensureFound(openBedAmong(known, crop.bedId), 'PlantInstance', crop.id);
    for (const id of namedBedIds) {
      ensureFound(openBedAmong(known, id), 'Bed', id);
    }

    const bedId = bedOf(crop);
    const bed = ensureFound(
      openBedAmong(known, bedId) ??
        openBedAmong(await this.beds.findOfAnyOwnerByIds([bedId]), bedId),
      'PlantInstance',
      crop.id
    );

    return { ownerId, crop, bedId, bed };
  }

  private async open<TRecord extends OwnedRecord>(
    entityName: string,
    id: string,
    userId: string,
    {
      record,
      isEditor
    }: {
      record: Nullable<TRecord>;
      isEditor: (record: TRecord) => Promise<boolean>;
    }
  ): Promise<Opened<TRecord>> {
    const found = ensureFound(record, entityName, id);
    if (found.userId === userId) return opened(found, 'owner');

    return opened(
      ensureFound((await isEditor(found)) ? found : null, entityName, id),
      'editor'
    );
  }

  private async openAll<TRecord extends OwnedRecord>(
    records: readonly TRecord[],
    userId: string,
    locationIdOf: (record: TRecord) => string | null
  ): Promise<Opened<TRecord>[]> {
    const locationIds = new Set(
      records
        .filter((record) => record.userId !== userId)
        .flatMap((record) => locationIdOf(record) ?? [])
    );
    const accesses =
      locationIds.size === 0
        ? []
        : await this.accesses.findByEditorAndLocations(userId, [
            ...locationIds
          ]);
    const shared = new Set(
      accesses.map(({ locationId, ownerId }) => placeKey(locationId, ownerId))
    );

    return records.flatMap((record) => {
      if (record.userId === userId) return [opened(record, 'owner')];

      const locationId = locationIdOf(record);
      return locationId !== null &&
        shared.has(placeKey(locationId, record.userId))
        ? [opened(record, 'editor')]
        : [];
    });
  }

  private async edits(
    userId: string,
    locationId: string | null,
    ownerId: string
  ): Promise<boolean> {
    if (locationId === null) return false;

    const access = await this.accesses.findByEditorAndLocation(
      userId,
      locationId
    );

    return access !== null && access.ownerId === ownerId;
  }
}
