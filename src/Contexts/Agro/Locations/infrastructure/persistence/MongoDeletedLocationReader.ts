import type { Db } from 'mongodb';

import { fromMongoId } from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import type {
  DeletedLocation,
  DeletedLocationReader
} from '../../application/queries/index.js';

const LOCATIONS_COLLECTION = 'locations';
const BEDS_COLLECTION = 'beds';
const GREENHOUSES_COLLECTION = 'greenhouses';

type SoftDeletedLocationDocument = {
  _id: unknown;
  userId: unknown;
  deletedAt: string;
  metadata: { updatedBy: string };
};

export class MongoDeletedLocationReader implements DeletedLocationReader {
  private readonly db: Db;

  constructor({ db }: { db: Db }) {
    this.db = db;
  }

  public async findLocationsWithActiveContents(
    deletedBefore: Date
  ): Promise<readonly DeletedLocation[]> {
    const documents = await this.db
      .collection(LOCATIONS_COLLECTION)
      .aggregate<SoftDeletedLocationDocument>([
        {
          $match: {
            status: 'deleted',
            deletedAt: { $lt: deletedBefore.toISOString() }
          }
        },
        { $sort: { deletedAt: 1 } },
        {
          $lookup: {
            from: BEDS_COLLECTION,
            let: { ownerId: '$userId', locId: '$_id' },
            pipeline: [
              {
                $match: {
                  deleted: false,
                  $expr: {
                    $and: [
                      { $eq: ['$userId', '$$ownerId'] },
                      { $eq: ['$locationId', '$$locId'] }
                    ]
                  }
                }
              },
              { $limit: 1 },
              { $project: { _id: 1 } }
            ],
            as: 'activeBeds'
          }
        },
        {
          $lookup: {
            from: GREENHOUSES_COLLECTION,
            let: { ownerId: '$userId', locId: '$_id' },
            pipeline: [
              {
                $match: {
                  status: 'active',
                  $expr: {
                    $and: [
                      { $eq: ['$userId', '$$ownerId'] },
                      { $eq: ['$locationId', '$$locId'] }
                    ]
                  }
                }
              },
              { $limit: 1 },
              { $project: { _id: 1 } }
            ],
            as: 'activeGreenhouses'
          }
        },
        {
          $match: {
            $or: [
              { activeBeds: { $ne: [] } },
              { activeGreenhouses: { $ne: [] } }
            ]
          }
        },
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
