import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import {
  type EndedStay,
  isPresenceEnd,
  type PresenceEndReason
} from '../../domain/entities/types/index.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import type {
  PlantRotationTraits,
  PlantRotationTraitsReader
} from '../queries/index.js';
import type {
  CropHistoryEntry,
  CropHistoryQuery
} from './interfaces/CropHistoryEntry.js';

export type ListCropHistoryDependencies = {
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  plantRotationTraitsReader: PlantRotationTraitsReader;
};

type CropStay = { crop: PlantInstance; stay: EndedStay };

const emptyPage = (
  pagination: PaginationParams
): PaginatedResult<CropHistoryEntry> => ({
  data: [],
  pagination: { ...pagination, totalPages: 0, totalItems: 0 }
});

const compareText = (a: string, b: string): number =>
  a < b ? -1 : Number(a > b);

const occupiedWithin = (
  { enteredAt, lastDay }: EndedStay,
  range: CropHistoryQuery['occupiedOn']
): boolean =>
  (range?.gte === undefined || lastDay.toString() >= range.gte) &&
  (range?.lte === undefined || enteredAt.toString() <= range.lte);

const endedFor = (
  { endReason }: EndedStay,
  endReasons: CropHistoryQuery['endReasons']
): boolean =>
  endReasons === undefined
    ? !isPresenceEnd(endReason)
    : endReason !== undefined && endReasons.includes(endReason);

const requestedPresenceEnds = (
  endReasons: CropHistoryQuery['endReasons']
): PresenceEndReason[] => (endReasons ?? []).filter(isPresenceEnd);

const matchesQuery = (
  stay: EndedStay,
  bedIds: ReadonlySet<string>,
  { occupiedOn, endReasons }: CropHistoryQuery
): boolean =>
  bedIds.has(stay.bedId) &&
  occupiedWithin(stay, occupiedOn) &&
  endedFor(stay, endReasons);

const byEndThenEntry =
  (order: 'asc' | 'desc') =>
  (a: CropStay, b: CropStay): number => {
    const direction = order === 'asc' ? 1 : -1;
    const byDays =
      compareText(a.stay.lastDay.toString(), b.stay.lastDay.toString()) ||
      compareText(a.stay.enteredAt.toString(), b.stay.enteredAt.toString());

    return byDays * direction || compareText(a.crop.id, b.crop.id);
  };

const toEntry = (
  crop: PlantInstance,
  stay: EndedStay,
  traits: PlantRotationTraits | undefined
): CropHistoryEntry => ({
  plantInstanceId: crop.id,
  bedId: stay.bedId,
  plantId: crop.plantId,
  ...(traits !== undefined && {
    familyId: traits.familyId,
    ...(traits.genus !== undefined && { genus: traits.genus }),
    spacingCm: { min: traits.spacingCm.min, max: traits.spacingCm.max }
  }),
  ...(stay.position !== undefined && {
    position: stay.position.toPrimitives()
  }),
  ...(crop.seedLotId !== undefined && { seedLotId: crop.seedLotId }),
  ...(crop.holeId !== undefined && { holeId: crop.holeId }),
  sownAt: crop.sownAt.toString(),
  enteredAt: stay.enteredAt.toString(),
  ...(stay.endedAt !== undefined && { endedAt: stay.endedAt.toString() }),
  ...(stay.removedAt !== undefined && {
    removedAt: stay.removedAt.toISOString()
  }),
  ...(stay.endReason !== undefined && { endReason: stay.endReason }),
  growthStatus: crop.growthStatus
});

export class ListCropHistory {
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly plantRotationTraitsReader: PlantRotationTraitsReader;

  constructor({
    bedRepository,
    plantInstanceRepository,
    plantRotationTraitsReader
  }: ListCropHistoryDependencies) {
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.plantRotationTraitsReader = plantRotationTraitsReader;
  }

  async execute(
    query: CropHistoryQuery,
    userId: string
  ): Promise<PaginatedResult<CropHistoryEntry>> {
    const bedIds = await this.ownedBeds(query.bedIds, userId);
    if (bedIds.size === 0) return emptyPage(query.pagination);

    const stays = (await this.staysOf(query, bedIds, userId))
      .filter(({ stay }) => matchesQuery(stay, bedIds, query))
      .sort(byEndThenEntry(query.order));
    const { page, limit } = query.pagination;
    const pageStays = stays.slice((page - 1) * limit, page * limit);

    return {
      data: await this.toEntries(pageStays),
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(stays.length / limit),
        totalItems: stays.length
      }
    };
  }

  private async ownedBeds(
    bedIds: readonly string[],
    userId: string
  ): Promise<ReadonlySet<string>> {
    const beds = await this.bedRepository.findOwnedActiveByIds(
      [...bedIds],
      userId
    );

    return new Set(beds.map((bed) => bed.id));
  }

  private async staysOf(
    { endReasons, occupiedOn }: CropHistoryQuery,
    bedIds: ReadonlySet<string>,
    userId: string
  ): Promise<CropStay[]> {
    const crops = await this.plantInstanceRepository.findEndedStaySources({
      userId,
      bedIds: [...bedIds],
      includedPresenceEndReasons: requestedPresenceEnds(endReasons),
      enteredNotAfter: occupiedOn?.lte
    });

    return crops.flatMap((crop) =>
      crop.endedStays().map((stay) => ({ crop, stay }))
    );
  }

  private async toEntries(stays: CropStay[]): Promise<CropHistoryEntry[]> {
    const plantIds = [...new Set(stays.map(({ crop }) => crop.plantId))];
    const traits =
      plantIds.length === 0
        ? []
        : await this.plantRotationTraitsReader.findRotationTraitsByIds(
            plantIds
          );
    const traitsById = new Map(traits.map((plant) => [plant.id, plant]));

    return stays.map(({ crop, stay }) =>
      toEntry(crop, stay, traitsById.get(crop.plantId))
    );
  }
}
