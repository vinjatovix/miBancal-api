import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { createUserId } from '../../../../Auth/domain/UserId.js';
import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { createBedId } from '../../../Beds/domain/BedId.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type {
  PrickedOutCrop,
  PrickingOutLog,
  PrickingOutReport
} from '../../../PlantInstances/application/interfaces/PrickingOutLog.js';
import { randomCultivationLogEntryId } from '../../domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import { type LogPlace, readLogPlaces } from './logPlaces.js';

export type RecordPrickingsOutDependencies = {
  bedRepository: BedRepository;
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  locationRepository: LocationRepository;
  eventBus: EventBus;
  unitOfWork: UnitOfWork;
};

type PrickingOutGroup = {
  readonly fromBedId: string;
  readonly toBedId: string;
  readonly date: CalendarDate;
  readonly crops: PrickedOutCrop[];
};

function groupPrickingsOut(
  crops: readonly PrickedOutCrop[],
  fallbackDate: CalendarDate
): Map<string, PrickingOutGroup> {
  const groups = new Map<string, PrickingOutGroup>();
  for (const crop of crops) {
    const cropDate = crop.on ?? fallbackDate;
    const key = `${crop.fromBedId}:${crop.toBedId}:${cropDate.toString()}`;
    const group = groups.get(key);
    if (group) {
      group.crops.push(crop);
    } else {
      groups.set(key, {
        fromBedId: crop.fromBedId,
        toBedId: crop.toBedId,
        date: cropDate,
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

function buildPrickingOutEntry(
  group: PrickingOutGroup,
  ownerId: string,
  actor: string,
  at: Date,
  places: ReadonlyMap<string, LogPlace>
): CultivationLogEntry {
  return CultivationLogEntry.recordAutomatic({
    id: randomCultivationLogEntryId(),
    userId: createUserId(ownerId),
    type: 'prickingOut',
    bedId: createBedId(group.toBedId),
    bedChange: {
      fromBedId: group.fromBedId,
      toBedId: group.toBedId
    },
    date: group.date,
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

export class RecordPrickingsOut implements PrickingOutLog {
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
  }: RecordPrickingsOutDependencies) {
    this.bedRepository = bedRepository;
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.locationRepository = locationRepository;
    this.eventBus = eventBus;
    this.unitOfWork = unitOfWork;
  }

  async record(report: PrickingOutReport): Promise<void> {
    if (report.crops.length === 0) return;

    const { ownerId, actor, at, on } = report;
    const groups = groupPrickingsOut(report.crops, on);
    const bedIds = [
      ...new Set([...groups.values()].flatMap((g) => [g.fromBedId, g.toBedId]))
    ];
    const places = await readLogPlaces(
      {
        bedRepository: this.bedRepository,
        locationRepository: this.locationRepository
      },
      bedIds,
      ownerId
    );

    const entries = [...groups.values()].map((group) =>
      buildPrickingOutEntry(group, ownerId, actor, at, places)
    );
    const events = entries.flatMap((entry) => entry.pullDomainEvents());

    await this.unitOfWork.run(async () => {
      await this.cultivationLogEntryRepository.createMany(entries);
      await this.eventBus.publish(events);
    });
  }
}
