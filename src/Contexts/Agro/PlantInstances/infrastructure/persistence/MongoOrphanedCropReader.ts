import type { Db } from 'mongodb';

import { fromMongoId } from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import type {
  OrphanedCropBed,
  OrphanedCropReader
} from '../../application/queries/index.js';
import { PlantInstanceLifecycleStatus } from '../../domain/entities/types/index.js';

const BEDS_COLLECTION = 'beds';
const PLANT_INSTANCES_COLLECTION = 'plant_instances';

type SoftDeletedBedDocument = {
  _id: unknown;
  userId: unknown;
  deletedAt: string;
  metadata: { updatedBy: string };
};

export class MongoOrphanedCropReader implements OrphanedCropReader {
  private readonly db: Db;

  constructor({ db }: { db: Db }) {
    this.db = db;
  }

  public async findBedsWithOrphanedCrops(
    deletedBefore: Date
  ): Promise<readonly OrphanedCropBed[]> {
    const documents = await this.db
      .collection(BEDS_COLLECTION)
      .aggregate<SoftDeletedBedDocument>([
        {
          $match: {
            deleted: true,
            deletedAt: { $lt: deletedBefore.toISOString() }
          }
        },
        { $sort: { deletedAt: 1 } },
        {
          $lookup: {
            from: PLANT_INSTANCES_COLLECTION,
            localField: '_id',
            foreignField: 'bedId',
            let: { ownerId: '$userId' },
            pipeline: [
              {
                $match: {
                  instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
                  $expr: { $eq: ['$userId', '$$ownerId'] }
                }
              },
              { $limit: 1 },
              { $project: { _id: 1 } }
            ],
            as: 'activeCrops'
          }
        },
        { $match: { activeCrops: { $ne: [] } } },
        {
          $project: {
            _id: 1,
            userId: 1,
            deletedAt: 1,
            'metadata.updatedBy': 1
          }
        }
      ])
      .toArray();

    return documents.map((document) => ({
      id: fromMongoId(document._id),
      ownerId: fromMongoId(document.userId),
      deletedBy: document.metadata.updatedBy,
      deletedAt: new Date(document.deletedAt)
    }));
  }
}
