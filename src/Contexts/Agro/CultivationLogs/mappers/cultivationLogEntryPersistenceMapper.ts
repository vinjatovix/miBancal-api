import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { CultivationLogEntry } from '../domain/entities/CultivationLogEntry.js';
import type { CultivationLogDetails } from '../domain/entities/types/index.js';
import type {
  MongoCultivationLogDetails,
  MongoCultivationLogEntryDocument
} from '../infrastructure/persistence/types/MongoCultivationLogEntryDocument.js';
import type { CultivationLogEntryPersistenceMapper } from './interfaces/CultivationLogEntryPersistenceMapper.js';

const detailsToMongo = (
  details: CultivationLogDetails
): MongoCultivationLogDetails =>
  'toBedId' in details
    ? {
        fromBedId: toMongoId(details.fromBedId),
        toBedId: toMongoId(details.toBedId)
      }
    : details;

const detailsFromMongo = (
  details: MongoCultivationLogDetails
): CultivationLogDetails =>
  'toBedId' in details
    ? {
        fromBedId: fromMongoId(details.fromBedId),
        toBedId: fromMongoId(details.toBedId)
      }
    : details;

export const cultivationLogEntryPersistenceMapper: CultivationLogEntryPersistenceMapper =
  {
    fromMongoDocument(
      document: MongoCultivationLogEntryDocument
    ): CultivationLogEntry {
      const {
        _id,
        userId,
        bedId,
        plantInstanceId,
        plantId,
        details,
        ...fields
      } = document;

      return CultivationLogEntry.fromPrimitives({
        ...fields,
        id: fromMongoId(_id),
        userId: fromMongoId(userId),
        bedId: fromMongoId(bedId),
        ...(plantInstanceId !== undefined && {
          plantInstanceId: fromMongoId(plantInstanceId)
        }),
        ...(plantId !== undefined && { plantId: fromMongoId(plantId) }),
        ...(details !== undefined && { details: detailsFromMongo(details) })
      });
    },

    toMongoDocument(
      entry: CultivationLogEntry
    ): MongoCultivationLogEntryDocument {
      const {
        id,
        userId,
        bedId,
        plantInstanceId,
        plantId,
        details,
        ...fields
      } = entry.toPrimitives();

      return {
        _id: toMongoId(id),
        userId: toMongoId(userId),
        bedId: toMongoId(bedId),
        ...(plantInstanceId !== undefined && {
          plantInstanceId: toMongoId(plantInstanceId)
        }),
        ...(plantId !== undefined && { plantId: toMongoId(plantId) }),
        ...(details !== undefined && { details: detailsToMongo(details) }),
        ...fields
      };
    }
  };
