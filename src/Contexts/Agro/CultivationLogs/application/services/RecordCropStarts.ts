import { createUserId } from '../../../../Auth/domain/UserId.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type {
  CropStartLog,
  CropStartReport
} from '../../../PlantInstances/application/interfaces/CropStartLog.js';
import {
  type CropStartChange,
  concernsTheLog,
  nurseryOf
} from '../../../PlantInstances/domain/entities/types/index.js';
import { randomCultivationLogEntryId } from '../../domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import {
  type NewCropStart,
  cropStartChanges
} from '../../domain/services/cropStartChanges.js';
import { type LogPlace, readLogPlaces } from './logPlaces.js';

export type RecordCropStartsDependencies = {
  bedRepository: BedRepository;
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  locationRepository: LocationRepository;
};

const placesOf = (
  crops: readonly CropStartChange[]
): { bedIds: string[]; days: string[] } => {
  const starts = crops.flatMap(({ before, after }) =>
    [before, after].filter((start) => start !== undefined)
  );

  return {
    bedIds: [...new Set(starts.map(({ bedId }) => bedId))],
    days: [...new Set(starts.map(({ day }) => day.toString()))]
  };
};

const entryOf = (
  start: NewCropStart,
  { ownerId, at }: CropStartReport,
  places: ReadonlyMap<string, LogPlace>
): CultivationLogEntry => {
  const { type, bedId, day, recordedBy, crops } = start;

  return CultivationLogEntry.recordAutomatic({
    id: randomCultivationLogEntryId(),
    userId: createUserId(ownerId),
    type,
    bedId,
    date: day,
    nursery: nurseryOf(start),
    crops,
    recordedAt: at,
    recordedBy,
    ...places.get(bedId)
  });
};

export class RecordCropStarts implements CropStartLog {
  private readonly bedRepository: BedRepository;
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly locationRepository: LocationRepository;

  constructor({
    bedRepository,
    cultivationLogEntryRepository,
    locationRepository
  }: RecordCropStartsDependencies) {
    this.bedRepository = bedRepository;
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.locationRepository = locationRepository;
  }

  async follow(report: CropStartReport): Promise<void> {
    const { ownerId, actor } = report;
    const crops = report.crops.filter(concernsTheLog);
    const { bedIds, days } = placesOf(crops);
    if (bedIds.length === 0) return;

    // Before any read: two people that confirm crops of one bed at once would
    // each write an entry of their own, because they change no common document.
    await this.bedRepository.raiseSowingsRevision(bedIds, ownerId);
    const { created, changed, deleted } = cropStartChanges(
      await this.cultivationLogEntryRepository.findCropStarts({
        userId: ownerId,
        bedIds,
        days
      }),
      crops,
      actor
    );
    const places = await readLogPlaces(
      {
        bedRepository: this.bedRepository,
        locationRepository: this.locationRepository
      },
      created.map(({ bedId }) => bedId),
      ownerId
    );

    await this.cultivationLogEntryRepository.writeCropStarts({
      created: created.map((start) => entryOf(start, report, places)),
      changed,
      deleted
    });
  }
}
