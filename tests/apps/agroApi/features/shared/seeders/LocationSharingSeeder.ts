import type { AppContainer } from '../../../../../../src/apps/agroApi/container.js';
import { createBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { BedName } from '../../../../../../src/Contexts/Agro/Beds/domain/BedName.js';
import { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedProps } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedProps.js';
import type { BedRepository } from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import type { BedEnvironment } from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import type { BedType } from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { bedDomainMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { GreenhouseName } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/GreenhouseName.js';
import type { GreenhouseRepository } from '../../../../../../src/Contexts/Agro/Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../../../../src/Contexts/Agro/Locations/domain/repositories/interfaces/LocationRepository.js';
import type {
  InvitedEmail,
  InvitedEmailProps
} from '../../../../../../src/Contexts/Agro/LocationSharing/domain/entities/InvitedEmail.js';
import type { LocationAccess } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/entities/LocationAccess.js';
import type { InvitedEmailRepository } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/repositories/interfaces/InvitedEmailRepository.js';
import type { LocationAccessRepository } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/repositories/interfaces/LocationAccessRepository.js';
import type {
  HandoverBed,
  HandoverItem,
  HandoverLog
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/HandoverLog.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  type CropGrowthStatus,
  type PlantInstanceProps
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { createHoleId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/HoleId.js';
import type { PlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { createPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type { SeedLotRepository } from '../../../../../../src/Contexts/Agro/SeedLots/domain/repositories/interfaces/SeedLotRepository.js';
import { createSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { Coordinates } from '../../../../../../src/shared/domain/value-objects/Coordinates.js';
import { BedFactory } from '../../../../../Contexts/Agro/Beds/domain/mothers/BedFactory.js';
import { GreenhouseFactory } from '../../../../../Contexts/Agro/Greenhouses/domain/mothers/GreenhouseFactory.js';
import { LocationFactory } from '../../../../../Contexts/Agro/Locations/domain/mothers/LocationFactory.js';
import { InvitedEmailMother } from '../../../../../Contexts/Agro/LocationSharing/domain/mothers/InvitedEmailMother.js';
import { LocationAccessMother } from '../../../../../Contexts/Agro/LocationSharing/domain/mothers/LocationAccessMother.js';
import { PlantInstanceMother } from '../../../../../Contexts/Agro/PlantInstances/domain/mothers/PlantInstanceMother.js';
import { SeedLotFactory } from '../../../../../Contexts/Agro/SeedLots/domain/mothers/SeedLotFactory.js';
import type { SeededUser } from './UserSeeder.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const VALIDITY_DAYS = 7;

export type SeededInvitationState = 'pending' | 'declined' | 'expired';

type Point = { x: number; y: number };

export type SeededBed = {
  bedType?: BedType;
  environment?: BedEnvironment;
  width?: number;
  height?: number;
  position?: Point;
  rotation?: number;
};

export type SeededCrop = {
  growthStatus?: CropGrowthStatus;
  sownAt?: string;
  germinatedAt?: string;
  variety?: string;
  notes?: string;
  seedLotId?: string;
  holeId?: string;
  boughtOn?: string;
  nursery?: string;
  arrivedOn?: string;
  isSowingEstimated?: boolean;
  sownHere?: true;
  position?: Point;
  version?: number;
};

export type SeededHandover = {
  giver: SeededUser;
  on: string;
  at: Date;
};

/** `since` is absent for the bed where the crop was sown. */
type Stay = { bedId: string; since?: string };

const entryOf = (
  dates: Partial<InvitedEmailProps>,
  invitation?: { accountId: string; state: SeededInvitationState }
): InvitedEmail => {
  if (invitation === undefined) {
    return InvitedEmailMother.withoutInvitation(dates);
  }

  const accountId = createUserId(invitation.accountId);
  return invitation.state === 'declined'
    ? InvitedEmailMother.declined(accountId, dates)
    : InvitedEmailMother.pending(accountId, dates);
};

const bedFieldsOf = ({
  bedType,
  environment,
  width,
  height,
  position,
  rotation = 0
}: SeededBed): Partial<BedProps> => ({
  ...(bedType && { bedType }),
  ...(environment && { environment }),
  ...(width !== undefined && { width: PositiveNumber.create(width) }),
  ...(height !== undefined && { height: PositiveNumber.create(height) }),
  ...(position && { position, rotation, netOrientation: rotation })
});

const sourceOf = ({
  seedLotId,
  holeId,
  boughtOn,
  nursery,
  arrivedOn,
  isSowingEstimated
}: SeededCrop): Partial<PlantInstanceProps> => ({
  ...(seedLotId && { seedLotId: createSeedLotId(seedLotId) }),
  ...(holeId && { holeId: createHoleId(holeId) }),
  ...(boughtOn && {
    boughtSeedling: PlantInstanceMother.seedlingRecord(
      boughtOn,
      isSowingEstimated,
      nursery
    )
  }),
  ...(arrivedOn && {
    arrival: PlantInstanceMother.arrivalRecord(arrivedOn, isSowingEstimated)
  })
});

const cropFieldsOf = (crop: SeededCrop): Partial<PlantInstanceProps> => ({
  ...sourceOf(crop),
  position: crop.position && new Coordinates(crop.position.x, crop.position.y),
  variety: crop.variety,
  notes: crop.notes,
  ...(crop.sownHere && { sownHere: crop.sownHere }),
  ...(crop.growthStatus && { growthStatus: crop.growthStatus }),
  ...(crop.sownAt && { sownAt: PlantInstanceMother.sownOn(crop.sownAt) }),
  ...(crop.germinatedAt && {
    germinatedAt: PlantInstanceMother.germinatedOn(crop.germinatedAt)
  }),
  ...(crop.version !== undefined && { version: crop.version })
});

const handoverBedOf = (bed: Bed): HandoverBed => ({
  id: bed.id,
  name: bed.name.value,
  locationId: bed.locationId
});

/**
 * Stores gardens, accesses and invitations directly in the database, for any
 * account. The author of every record is its owner.
 */
export const LocationSharingSeeder = (container: AppContainer) => {
  const locations = (): LocationRepository =>
    container.resolve('locationRepository');
  const accesses = (): LocationAccessRepository =>
    container.resolve('locationAccessRepository');

  const beds = (): BedRepository => container.resolve('bedRepository');
  const crops = (): PlantInstanceRepository =>
    container.resolve('plantInstanceRepository');

  const bedOf = async (bedId: string): Promise<Bed> => {
    const bed = await beds().findActiveOfAnyOwnerById(bedId);
    if (bed === null) {
      throw new TypeError(`LocationSharingSeeder: no bed ${bedId}`);
    }

    return bed;
  };

  const locationOf = async (locationId: string): Promise<Location> => {
    const location = await locations().findActiveOfAnyOwnerById(locationId);
    if (location === null) {
      throw new TypeError(`LocationSharingSeeder: no location ${locationId}`);
    }

    return location;
  };

  const closeCrop = async (
    crop: PlantInstance,
    close: (crop: PlantInstance) => void
  ): Promise<void> => {
    const current = crop.toPrimitives();
    close(crop);
    await crops().updateWithDiff(current, crop.toPrimitives());
  };

  const recordHandover = (
    { giver, on, at }: SeededHandover,
    receiverId: string,
    item: HandoverItem
  ): Promise<void> =>
    container.resolve<HandoverLog>('handoverLog').record({
      giverId: createUserId(giver.id),
      giverName: giver.username,
      receiverId: createUserId(receiverId),
      on: CalendarDate.parse(on, 'handedOverAt'),
      at,
      items: [item]
    });

  return {
    async location(owner: SeededUser, name: string): Promise<string> {
      const location = LocationFactory.domainBase({
        userId: createUserId(owner.id),
        name,
        metadata: Metadata.create(owner.username)
      });
      await locations().create(location);

      return location.id;
    },

    async greenhouse(locationId: string, name: string): Promise<string> {
      const { userId, metadata } = await locationOf(locationId);
      const greenhouse = GreenhouseFactory.create({
        userId,
        locationId,
        name: new GreenhouseName(name),
        metadata: Metadata.create(metadata.createdBy)
      });
      await container
        .resolve<GreenhouseRepository>('greenhouseRepository')
        .create(greenhouse);

      return greenhouse.id;
    },

    async bed(
      locationId: string,
      name: string,
      position?: Point
    ): Promise<string> {
      const { userId, metadata } = await locationOf(locationId);
      const bed = BedFactory.create({
        userId,
        locationId,
        name: new BedName(name),
        width: PositiveNumber.create(100),
        height: PositiveNumber.create(100),
        bedType: 'container',
        metadata: Metadata.create(metadata.createdBy),
        ...(position && { position, rotation: 0 })
      });
      await beds().save(bed);

      return bed.id;
    },

    async bedWith(
      place: { locationId: string } | { owner: SeededUser },
      name: string,
      fields: SeededBed
    ): Promise<string> {
      const location =
        'locationId' in place ? await locationOf(place.locationId) : null;
      const owner =
        'owner' in place
          ? { id: place.owner.id, username: place.owner.username }
          : {
              id: location?.userId ?? '',
              username: location?.metadata.createdBy ?? ''
            };
      const bed = BedFactory.create({
        userId: createUserId(owner.id),
        locationId: location?.id ?? null,
        name: new BedName(name),
        metadata: Metadata.create(owner.username),
        ...bedFieldsOf({ width: 100, height: 100, ...fields })
      });
      await beds().save(bed);

      return bed.id;
    },

    async cropWith(
      bedId: string,
      plantId: string,
      fields: SeededCrop
    ): Promise<string> {
      const bed = await bedOf(bedId);
      const crop = PlantInstanceMother.create({
        userId: createUserId(bed.userId),
        bedId: createBedId(bedId),
        plantId: createPlantId(plantId),
        metadata: Metadata.create(bed.metadata.createdBy),
        ...cropFieldsOf(fields)
      });
      await crops().save(crop);

      return crop.id;
    },

    async seedLotWith(
      owner: SeededUser,
      plantId: string,
      { variety, isDeleted }: { variety?: string; isDeleted: boolean }
    ): Promise<string> {
      const build = isDeleted ? SeedLotFactory.deleted : SeedLotFactory.create;
      const seedLot = build({
        userId: createUserId(owner.id),
        plantId: createPlantId(plantId),
        metadata: Metadata.create(owner.username),
        ...(variety && { variety })
      });
      await container
        .resolve<SeedLotRepository>('seedLotRepository')
        .create(seedLot);

      return seedLot.id;
    },

    /** The new crops come by the id of the crop that each one was. */
    async handedOverBed(
      bedId: string,
      locationId: string,
      handover: SeededHandover
    ): Promise<{ bedId: string; crops: Map<string, string> }> {
      const { giver, at } = handover;
      const on = CalendarDate.parse(handover.on, 'handedOverAt');
      const given = await bedOf(bedId);
      const { id, userId: receiverId } = await locationOf(locationId);
      const received = given.handOverTo(
        { receiverId, locationId: id, geo: null },
        giver.username,
        at
      );
      const current = bedDomainMapper.toPrimitives(given);
      const standing = await crops().findActiveByBedIds([bedId], given.userId);
      const living = standing.filter((crop) => crop.isLiving());
      const arrived = living.map((crop) =>
        crop.arriveIn(
          { on, receiverId, bedId: received.id },
          giver.username,
          at
        )
      );

      given.markAsDeleted(giver.username, at);
      await beds().updateWithDiff(current, bedDomainMapper.toPrimitives(given));
      for (const crop of living) {
        await closeCrop(crop, (closed) => {
          closed.handOver(on, giver.username, at);
        });
      }
      await beds().save(received);
      await crops().saveMany(arrived);
      await recordHandover(handover, receiverId, {
        scope: 'bed',
        from: handoverBedOf(given),
        to: handoverBedOf(received),
        crops: living.map((crop, index) => ({
          plantId: crop.plantId,
          leftAs: crop.id,
          arrivedAs: arrived[index]?.id ?? crop.id
        }))
      });

      return {
        bedId: received.id,
        crops: new Map(
          living.map((crop, index) => [crop.id, arrived[index]?.id ?? crop.id])
        )
      };
    },

    async handedOverCrop(
      cropId: string,
      bedId: string,
      handover: SeededHandover
    ): Promise<string> {
      const { giver, at } = handover;
      const on = CalendarDate.parse(handover.on, 'handedOverAt');
      const crop = await crops().findActiveOfAnyOwnerById(cropId);
      if (crop === null) {
        throw new TypeError(`LocationSharingSeeder: no crop ${cropId}`);
      }
      const origin = await bedOf(crop.bedId);
      const target = await bedOf(bedId);
      const arrived = crop.arriveIn(
        {
          on,
          receiverId: target.userId,
          bedId: target.id,
          replanting: { ...(target.bedType && { bedType: target.bedType }) }
        },
        giver.username,
        at
      );

      await closeCrop(crop, (closed) => {
        closed.handOver(on, giver.username, at);
      });
      await crops().save(arrived);
      await recordHandover(handover, target.userId, {
        scope: 'instance',
        from: handoverBedOf(origin),
        to: handoverBedOf(target),
        crop: {
          plantId: crop.plantId,
          leftAs: crop.id,
          arrivedAs: arrived.id
        }
      });

      return arrived.id;
    },

    async crop(
      bedId: string,
      plantId: string,
      position?: Point
    ): Promise<string> {
      const bed = await bedOf(bedId);
      const crop = PlantInstanceMother.create({
        userId: createUserId(bed.userId),
        bedId: createBedId(bedId),
        plantId: createPlantId(plantId),
        metadata: Metadata.create(bed.metadata.createdBy),
        ...(position && { position: new Coordinates(position.x, position.y) })
      });
      await crops().save(crop);

      return crop.id;
    },

    async crops(
      bedId: string,
      plantId: string,
      growthStatus: CropGrowthStatus,
      count: number
    ): Promise<string[]> {
      const bed = await bedOf(bedId);
      const seeded = Array.from({ length: count }, () =>
        PlantInstanceMother.create({
          userId: createUserId(bed.userId),
          bedId: createBedId(bedId),
          plantId: createPlantId(plantId),
          growthStatus,
          metadata: Metadata.create(bed.metadata.createdBy)
        })
      );
      await crops().saveMany(seeded);

      return seeded.map(({ id }) => id);
    },

    async bedWithoutLocation(owner: SeededUser, name: string): Promise<string> {
      const bed = BedFactory.create({
        userId: createUserId(owner.id),
        locationId: null,
        name: new BedName(name),
        metadata: Metadata.create(owner.username)
      });
      await beds().save(bed);

      return bed.id;
    },

    async moveBed(bedId: string, locationId: string): Promise<void> {
      const bed = await bedOf(bedId);
      bed.relocate(locationId, null, bed.metadata.createdBy);
      await beds().save(bed);
    },

    async movedCrop(
      stays: readonly Stay[],
      plantId: string,
      harvestedOn?: string
    ): Promise<string> {
      const last = await bedOf(stays.at(-1)?.bedId ?? '');
      const crop = PlantInstanceMother.withTransplants(
        stays.map(({ bedId }) => createBedId(bedId)),
        stays.flatMap(({ since }) => since ?? []),
        {
          userId: createUserId(last.userId),
          plantId: createPlantId(plantId),
          metadata: Metadata.create(last.metadata.createdBy),
          ...(harvestedOn &&
            PlantInstanceMother.ending(CropEndReason.HARVESTED, harvestedOn))
        }
      );
      await crops().save(crop);

      return crop.id;
    },

    async seedLot(owner: SeededUser, plantId: string): Promise<string> {
      const seedLot = SeedLotFactory.create({
        userId: createUserId(owner.id),
        plantId: createPlantId(plantId),
        metadata: Metadata.create(owner.username)
      });
      await container
        .resolve<SeedLotRepository>('seedLotRepository')
        .create(seedLot);

      return seedLot.id;
    },

    async access(
      locationId: string,
      editorId: string
    ): Promise<LocationAccess> {
      const { id, userId } = await locationOf(locationId);
      const access = LocationAccessMother.create({
        locationId: id,
        ownerId: userId,
        editorId: createUserId(editorId)
      });
      await accesses().create(access);

      return access;
    },

    async endedAccess(locationId: string, editorId: string): Promise<void> {
      const { id } = await this.access(locationId, editorId);
      await accesses().deleteByIdAndLocation(id, locationId);
    },

    async stoppedAccess(locationId: string, editorId: string): Promise<void> {
      await accesses().deleteByEditorAndLocation(editorId, locationId);
    },

    async invitedEmail(
      locationId: string,
      email: string,
      now: Date,
      invitation?: { accountId: string; state: SeededInvitationState }
    ): Promise<string> {
      const { id, userId } = await locationOf(locationId);
      const isExpired = invitation?.state === 'expired';
      const sentAt = new Date(
        now.getTime() - (isExpired ? VALIDITY_DAYS + 1 : 1) * DAY_MS
      );
      const dates = {
        locationId: id,
        ownerId: userId,
        email,
        sentAt,
        expiresAt: new Date(sentAt.getTime() + VALIDITY_DAYS * DAY_MS)
      };
      const entry = entryOf(dates, invitation);
      await container
        .resolve<InvitedEmailRepository>('invitedEmailRepository')
        .replace(entry);

      return entry.invitation?.id ?? entry.id;
    }
  };
};
