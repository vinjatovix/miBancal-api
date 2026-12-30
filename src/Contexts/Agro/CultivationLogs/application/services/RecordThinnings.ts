import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { createUserId } from '../../../../Auth/domain/UserId.js';
import { createBedId } from '../../../Beds/domain/BedId.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type {
  ThinnedCrop,
  ThinningLog,
  ThinningReport
} from '../../../PlantInstances/application/interfaces/ThinningLog.js';
import { randomCultivationLogEntryId } from '../../domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import { readLogPlaces } from './logPlaces.js';

export type RecordThinningsDependencies = {
  bedRepository: BedRepository;
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  locationRepository: LocationRepository;
};

type ThinningGroup = {
  readonly bedId: string;
  readonly date: CalendarDate;
  readonly crops: ThinnedCrop[];
};

export class RecordThinnings implements ThinningLog {
  private readonly bedRepository: BedRepository;
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly locationRepository: LocationRepository;

  constructor({
    bedRepository,
    cultivationLogEntryRepository,
    locationRepository
  }: RecordThinningsDependencies) {
    this.bedRepository = bedRepository;
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.locationRepository = locationRepository;
  }

  async record(report: ThinningReport): Promise<void> {
    if (report.crops.length === 0) return;

    const { ownerId, actor, at, bedId } = report;
    const groups = new Map<string, ThinningGroup>();

    for (const crop of report.crops) {
      const cropBedId = crop.bedId ?? bedId;
      const key = `${cropBedId}:${crop.endedAt.toString()}`;
      const group = groups.get(key);
      if (group) {
        group.crops.push(crop);
      } else {
        groups.set(key, {
          bedId: cropBedId,
          date: crop.endedAt,
          crops: [crop]
        });
      }
    }

    const bedIds = [...new Set([...groups.values()].map((g) => g.bedId))];
    const places = await readLogPlaces(
      {
        bedRepository: this.bedRepository,
        locationRepository: this.locationRepository
      },
      bedIds,
      ownerId
    );

    const entries: CultivationLogEntry[] = [];
    for (const group of groups.values()) {
      entries.push(
        CultivationLogEntry.recordAutomatic({
          id: randomCultivationLogEntryId(),
          userId: createUserId(ownerId),
          type: 'thinning',
          bedId: createBedId(group.bedId),
          date: group.date,
          crops: group.crops.map((c) => ({
            plantInstanceId: c.id,
            plantId: c.plantId
          })),
          recordedAt: at,
          recordedBy: actor,
          ...places.get(group.bedId)
        })
      );
    }

    await this.cultivationLogEntryRepository.createMany(entries);
  }
}
