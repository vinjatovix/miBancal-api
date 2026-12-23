import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { PlantInstance } from '../../../PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { SeedLot } from '../../../SeedLots/domain/entities/SeedLot.js';
import type { SeedLotRepository } from '../../../SeedLots/domain/repositories/interfaces/SeedLotRepository.js';
import type { LocationPermission } from '../../domain/entities/LocationAccess.js';
import type { LocationAccessRepository } from '../../domain/repositories/interfaces/LocationAccessRepository.js';

export type GardenPermission = {
  readonly ownerId: string;
  readonly permission: LocationPermission;
};

/** A record that the user can open, with the owner whose queries reach its content. */
export type Opened<TRecord> = GardenPermission & {
  readonly record: TRecord;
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

const opened = <TRecord extends OwnedRecord>(
  record: TRecord,
  permission: LocationPermission
): Opened<TRecord> => ({ record, ownerId: record.userId, permission });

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
