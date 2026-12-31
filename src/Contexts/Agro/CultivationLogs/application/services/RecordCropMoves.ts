import { createUserId } from '../../../../Auth/domain/UserId.js';
import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { createBedId } from '../../../Beds/domain/BedId.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type {
  CropMoveLog,
  CropMoveReport,
  LoggedCropMove
} from '../../../PlantInstances/application/interfaces/CropMoveLog.js';
import { randomCultivationLogEntryId } from '../../domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import { type LogPlace, readLogPlaces } from './logPlaces.js';

export type RecordCropMovesDependencies = {
  bedRepository: BedRepository;
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  locationRepository: LocationRepository;
  eventBus: EventBus;
  unitOfWork: UnitOfWork;
};

type CropMoveGroup = Pick<
  LoggedCropMove,
  'fromBedId' | 'toBedId' | 'toSeedbed'
> & {
  readonly crops: LoggedCropMove[];
};

function groupCropMoves(
  crops: readonly LoggedCropMove[]
): Map<string, CropMoveGroup> {
  const groups = new Map<string, CropMoveGroup>();
  for (const crop of crops) {
    const key = `${crop.fromBedId}:${crop.toBedId}:${crop.plantId}`;
    const group = groups.get(key);
    if (group) {
      group.crops.push(crop);
    } else {
      groups.set(key, {
        fromBedId: crop.fromBedId,
        toBedId: crop.toBedId,
        toSeedbed: crop.toSeedbed,
        crops: [crop]
      });
    }
  }
  return groups;
}

type TargetPlaceFields = {
  readonly bedName?: string;
  readonly locationId?: string;
  readonly locationName?: string;
};

type OriginPlaceFields = {
  readonly originBedName?: string;
  readonly originLocationId?: string;
  readonly originLocationName?: string;
};

function targetPlaceFields(place?: LogPlace): TargetPlaceFields {
  if (!place) return {};
  return {
    bedName: place.bedName,
    ...(place.locationId !== undefined && { locationId: place.locationId }),
    ...(place.locationName !== undefined && {
      locationName: place.locationName
    })
  };
}

function originPlaceFields(place?: LogPlace): OriginPlaceFields {
  if (!place) return {};
  return {
    originBedName: place.bedName,
    ...(place.locationId !== undefined && {
      originLocationId: place.locationId
    }),
    ...(place.locationName !== undefined && {
      originLocationName: place.locationName
    })
  };
}

function buildCropMoveEntry(
  group: CropMoveGroup,
  { ownerId, actor, at, on }: CropMoveReport,
  places: ReadonlyMap<string, LogPlace>
): CultivationLogEntry {
  return CultivationLogEntry.recordAutomatic({
    id: randomCultivationLogEntryId(),
    userId: createUserId(ownerId),
    type: group.toSeedbed ? 'prickingOut' : 'transplant',
    bedId: createBedId(group.toBedId),
    bedChange: {
      fromBedId: group.fromBedId,
      toBedId: group.toBedId
    },
    date: on,
    crops: group.crops.map((c) => ({
      plantInstanceId: c.id,
      plantId: c.plantId
    })),
    recordedAt: at,
    recordedBy: actor,
    ...targetPlaceFields(places.get(group.toBedId)),
    ...originPlaceFields(places.get(group.fromBedId))
  });
}

export class RecordCropMoves implements CropMoveLog {
  private readonly bedRepository: BedRepository;
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly locationRepository: LocationRepository;
  private readonly eventBus: EventBus;
  private readonly unitOfWork: UnitOfWork;

  constructor({
    bedRepository,
    cultivationLogEntryRepository,
    locationRepository,
    eventBus,
    unitOfWork
  }: RecordCropMovesDependencies) {
    this.bedRepository = bedRepository;
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.locationRepository = locationRepository;
    this.eventBus = eventBus;
    this.unitOfWork = unitOfWork;
  }

  async record(report: CropMoveReport): Promise<void> {
    if (report.crops.length === 0) return;

    const groups = groupCropMoves(report.crops);
    const bedIds = [
      ...new Set([...groups.values()].flatMap((g) => [g.fromBedId, g.toBedId]))
    ];
    const places = await readLogPlaces(
      {
        bedRepository: this.bedRepository,
        locationRepository: this.locationRepository
      },
      bedIds,
      report.ownerId
    );

    const entries = [...groups.values()].map((group) =>
      buildCropMoveEntry(group, report, places)
    );
    const events = entries.flatMap((entry) => entry.pullDomainEvents());

    await this.unitOfWork.run(async () => {
      await this.cultivationLogEntryRepository.createMany(entries);
      await this.eventBus.publish(events);
    });
  }
}
