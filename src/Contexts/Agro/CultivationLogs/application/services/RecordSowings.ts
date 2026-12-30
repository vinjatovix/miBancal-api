import { createUserId } from '../../../../Auth/domain/UserId.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type {
  SowingLog,
  SowingReport
} from '../../../PlantInstances/application/interfaces/SowingLog.js';
import {
  type CropSowingChange,
  isSameSowing
} from '../../../PlantInstances/domain/entities/types/index.js';
import { randomCultivationLogEntryId } from '../../domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import {
  type NewSowing,
  sowingChanges
} from '../../domain/services/sowingChanges.js';
import { type LogPlace, readLogPlaces } from './logPlaces.js';

export type RecordSowingsDependencies = {
  bedRepository: BedRepository;
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  locationRepository: LocationRepository;
};

const sowingsOf = (
  crops: readonly CropSowingChange[]
): { bedIds: string[]; days: string[] } => {
  const sowings = crops.flatMap(({ before, after }) =>
    [before, after].filter((sowing) => sowing !== undefined)
  );

  return {
    bedIds: [...new Set(sowings.map(({ bedId }) => bedId))],
    days: [...new Set(sowings.map(({ sownAt }) => sownAt.toString()))]
  };
};

const entryOf = (
  { bedId, sownAt, recordedBy, crops }: NewSowing,
  { ownerId, at }: SowingReport,
  places: ReadonlyMap<string, LogPlace>
): CultivationLogEntry =>
  CultivationLogEntry.recordAutomatic({
    id: randomCultivationLogEntryId(),
    userId: createUserId(ownerId),
    type: 'sowing',
    bedId,
    date: sownAt,
    crops,
    recordedAt: at,
    recordedBy,
    ...places.get(bedId)
  });

export class RecordSowings implements SowingLog {
  private readonly bedRepository: BedRepository;
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly locationRepository: LocationRepository;

  constructor({
    bedRepository,
    cultivationLogEntryRepository,
    locationRepository
  }: RecordSowingsDependencies) {
    this.bedRepository = bedRepository;
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.locationRepository = locationRepository;
  }

  async follow(report: SowingReport): Promise<void> {
    const { ownerId, actor } = report;
    const crops = report.crops.filter(
      ({ before, after }) => !isSameSowing(before, after)
    );
    const { bedIds, days } = sowingsOf(crops);
    if (bedIds.length === 0) return;

    // Before any read: two people that confirm crops of one bed at once would
    // each write an entry of their own, because they change no common document.
    await this.bedRepository.raiseSowingsRevision(bedIds, ownerId);
    const { created, changed, deleted } = sowingChanges(
      await this.cultivationLogEntryRepository.findSowings({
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

    await this.cultivationLogEntryRepository.writeSowings({
      created: created.map((sowing) => entryOf(sowing, report, places)),
      changed,
      deleted
    });
  }
}
