import type { UserId } from '../../../../Auth/domain/UserId.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type {
  HandedCrop,
  Handover,
  HandoverBed,
  HandoverItem,
  HandoverLog
} from '../../../PlantInstances/application/interfaces/HandoverLog.js';
import type { PlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import { randomCultivationLogEntryId } from '../../domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type {
  CropSnapshot,
  HandoverDirection
} from '../../domain/entities/types/index.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import {
  type LocationNames,
  logPlaceOf,
  readLocationNames
} from './logPlaces.js';

export type RecordHandoverDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  locationRepository: LocationRepository;
};

type HandoverSide = {
  readonly direction: HandoverDirection;
  readonly ownerId: UserId;
  readonly bedOf: (item: HandoverItem) => HandoverBed;
  readonly idOf: (crop: HandedCrop) => PlantInstanceId;
};

const sidesOf = ({ giverId, receiverId }: Handover): HandoverSide[] => [
  {
    direction: 'departure',
    ownerId: giverId,
    bedOf: ({ from }) => from,
    idOf: ({ leftAs }) => leftAs
  },
  {
    direction: 'arrival',
    ownerId: receiverId,
    bedOf: ({ to }) => to,
    idOf: ({ arrivedAs }) => arrivedAs
  }
];

const cropsOf = (item: HandoverItem): readonly HandedCrop[] =>
  item.scope === 'bed' ? item.crops : [item.crop];

const snapshotOf = (
  item: HandoverItem,
  { idOf }: HandoverSide
): CropSnapshot[] =>
  cropsOf(item).map((crop) => ({
    plantInstanceId: idOf(crop),
    plantId: crop.plantId
  }));

export class RecordHandover implements HandoverLog {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly locationRepository: LocationRepository;

  constructor({
    cultivationLogEntryRepository,
    locationRepository
  }: RecordHandoverDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.locationRepository = locationRepository;
  }

  async record(handover: Handover): Promise<void> {
    const entries: CultivationLogEntry[] = [];
    for (const side of sidesOf(handover)) {
      const names = await readLocationNames(
        this.locationRepository,
        handover.items.map((item) => side.bedOf(item)),
        side.ownerId
      );
      entries.push(
        ...handover.items.map((item) =>
          this.entryOf({ handover, item, side, names })
        )
      );
    }

    await this.cultivationLogEntryRepository.createMany(entries);
  }

  private entryOf({
    handover,
    item,
    side,
    names
  }: {
    handover: Handover;
    item: HandoverItem;
    side: HandoverSide;
    names: LocationNames;
  }): CultivationLogEntry {
    const bed = side.bedOf(item);

    return CultivationLogEntry.recordHandover({
      id: randomCultivationLogEntryId(),
      userId: side.ownerId,
      bedId: bed.id,
      target:
        item.scope === 'bed'
          ? { scope: 'bed', bedId: bed.id }
          : { scope: 'instance', plantInstanceId: side.idOf(item.crop) },
      direction: side.direction,
      date: handover.on,
      recordedAt: handover.at,
      recordedBy: handover.giverName,
      cropsSnapshot: snapshotOf(item, side),
      ...logPlaceOf(bed, names)
    });
  }
}
