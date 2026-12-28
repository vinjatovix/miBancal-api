import type { Db } from 'mongodb';

import {
  fromMongoId,
  toMongoId
} from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import type { SownSeedReader } from '../../../SeedLots/application/queries/index.js';
import type {
  SownSeed,
  SownSeedEndReason
} from '../../../SeedLots/domain/germination/index.js';
import type { SeedLotId } from '../../../SeedLots/domain/SeedLotId.js';
import {
  CropEndReason,
  CropGrowthStatus,
  PlantInstanceLifecycleStatus
} from '../../domain/entities/types/index.js';
import type { MongoPlantInstanceDocument } from './types/MongoPlantInstanceDocument.js';

const PLANT_INSTANCES_COLLECTION = 'plant_instances';

type SownSeedDocument = Pick<
  MongoPlantInstanceDocument,
  | '_id'
  | 'bedId'
  | 'sownAt'
  | 'holeId'
  | 'germinatedAt'
  | 'instanceStatus'
  | 'endReason'
  | 'growthStatus'
  | 'transplants'
>;

const SOWN_SEED_END_REASONS: Readonly<
  Record<Exclude<CropEndReason, CropEndReason.MISTAKE>, SownSeedEndReason>
> = {
  [CropEndReason.HARVESTED]: 'harvested',
  [CropEndReason.DEAD]: 'dead',
  [CropEndReason.NOT_GERMINATED]: 'not_germinated',
  [CropEndReason.THINNED]: 'thinned',
  [CropEndReason.HANDED_OVER]: 'handed_over'
};

// Crops removed as a mistake never reach here: the query leaves them out.
const sownSeedEndReasonOf = (
  endReason: CropEndReason | undefined
): SownSeedEndReason | undefined =>
  endReason === undefined || endReason === CropEndReason.MISTAKE
    ? undefined
    : SOWN_SEED_END_REASONS[endReason];

const SOWN_SEED_PROJECTION = {
  _id: 1,
  bedId: 1,
  sownAt: 1,
  holeId: 1,
  germinatedAt: 1,
  instanceStatus: 1,
  endReason: 1,
  growthStatus: 1,
  transplants: { $slice: 1 }
} as const;

// A seed stays in the batch of the bed it was sown in, wherever it moved.
const sowingBedOf = ({ bedId, transplants }: SownSeedDocument): string => {
  const [firstMove] = transplants ?? [];

  return fromMongoId(firstMove?.fromBedId ?? bedId);
};

const toSownSeed = (document: SownSeedDocument): SownSeed => {
  const endReason = sownSeedEndReasonOf(document.endReason);

  return {
    id: fromMongoId(document._id),
    sowingBedId: sowingBedOf(document),
    sownAt: document.sownAt,
    ...(document.holeId !== undefined && { holeId: document.holeId }),
    ...(document.germinatedAt !== undefined && {
      germinatedAt: document.germinatedAt
    }),
    removed: document.instanceStatus === PlantInstanceLifecycleStatus.REMOVED,
    ...(endReason !== undefined && { endReason }),
    seeded: document.growthStatus === CropGrowthStatus.SEEDED
  };
};

export class MongoSownSeedReader implements SownSeedReader {
  private readonly db: Db;

  constructor({ db }: { db: Db }) {
    this.db = db;
  }

  async findSownFromLot(
    seedLotId: SeedLotId,
    userId: string
  ): Promise<SownSeed[]> {
    const documents = await this.db
      .collection(PLANT_INSTANCES_COLLECTION)
      .find<SownSeedDocument>(
        {
          userId: toMongoId(userId),
          seedLotId: toMongoId(seedLotId),
          endReason: { $ne: CropEndReason.MISTAKE },
          boughtSeedling: { $exists: false }
        },
        { projection: SOWN_SEED_PROJECTION }
      )
      .toArray();

    return documents.map(toSownSeed);
  }
}
