import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { CultivationLogEntry } from '../domain/entities/CultivationLogEntry.js';
import type {
  CultivationLogDetails,
  CultivationLogEntryPrimitives
} from '../domain/entities/types/index.js';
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

const notEmpty = <T>(value: T | null | undefined): value is T =>
  value !== undefined && value !== null;

const snapshotsFromMongo = (document: MongoCultivationLogEntryDocument) => ({
  ...(notEmpty(document.bedName) && { bedName: document.bedName }),
  ...(notEmpty(document.locationId) && {
    locationId: fromMongoId(document.locationId)
  }),
  ...(notEmpty(document.locationName) && {
    locationName: document.locationName
  }),
  ...(notEmpty(document.originBedName) && {
    originBedName: document.originBedName
  }),
  ...(document.originLocationId !== undefined && {
    originLocationId: fromMongoId(document.originLocationId)
  }),
  ...(document.cropsSnapshot !== undefined && {
    cropsSnapshot: document.cropsSnapshot.map((crop) => ({
      plantInstanceId: fromMongoId(crop.plantInstanceId),
      plantId: fromMongoId(crop.plantId)
    }))
  })
});

const snapshotsToMongo = (primitives: CultivationLogEntryPrimitives) => ({
  ...(notEmpty(primitives.bedName) && {
    bedName: primitives.bedName
  }),
  ...(notEmpty(primitives.locationId) && {
    locationId: toMongoId(primitives.locationId)
  }),
  ...(notEmpty(primitives.locationName) && {
    locationName: primitives.locationName
  }),
  ...(notEmpty(primitives.originBedName) && {
    originBedName: primitives.originBedName
  }),
  ...(primitives.originLocationId !== undefined && {
    originLocationId: toMongoId(primitives.originLocationId)
  }),
  ...(primitives.cropsSnapshot !== undefined && {
    cropsSnapshot: primitives.cropsSnapshot.map((crop) => ({
      plantInstanceId: toMongoId(crop.plantInstanceId),
      plantId: toMongoId(crop.plantId)
    }))
  })
});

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
        plantInstanceIds,
        plantId,
        details,
        bedName: _bedName,
        locationId: _locationId,
        locationName: _locationName,
        originBedName: _originBedName,
        originLocationId: _originLocationId,
        cropsSnapshot: _cropsSnapshot,
        ...fields
      } = document;

      return CultivationLogEntry.fromPrimitives({
        ...fields,
        id: fromMongoId(_id),
        userId: fromMongoId(userId),
        bedId: fromMongoId(bedId),
        ...snapshotsFromMongo(document),
        ...(plantInstanceId !== undefined && {
          plantInstanceId: fromMongoId(plantInstanceId)
        }),
        ...(plantInstanceIds !== undefined && {
          plantInstanceIds: plantInstanceIds.map((cropId) =>
            fromMongoId(cropId)
          )
        }),
        ...(plantId !== undefined && { plantId: fromMongoId(plantId) }),
        ...(details !== undefined && { details: detailsFromMongo(details) })
      });
    },

    toMongoDocument(
      entry: CultivationLogEntry
    ): MongoCultivationLogEntryDocument {
      const primitives = entry.toPrimitives();
      const {
        id,
        userId,
        bedId,
        plantInstanceId,
        plantInstanceIds,
        plantId,
        details,
        bedName: _bedName,
        locationId: _locationId,
        locationName: _locationName,
        originBedName: _originBedName,
        originLocationId: _originLocationId,
        cropsSnapshot: _cropsSnapshot,
        ...fields
      } = primitives;

      return {
        _id: toMongoId(id),
        userId: toMongoId(userId),
        bedId: toMongoId(bedId),
        ...snapshotsToMongo(primitives),
        ...(plantInstanceId !== undefined && {
          plantInstanceId: toMongoId(plantInstanceId)
        }),
        ...(plantInstanceIds !== undefined && {
          plantInstanceIds: plantInstanceIds.map((cropId) => toMongoId(cropId))
        }),
        ...(plantId !== undefined && { plantId: toMongoId(plantId) }),
        ...(details !== undefined && { details: detailsToMongo(details) }),
        ...fields
      };
    }
  };
