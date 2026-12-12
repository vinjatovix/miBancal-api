import type { Binary, UUID } from 'mongodb';
import {
  fromMongoId,
  toMongoId
} from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import type { TransplantRecordPrimitives } from '../../domain/entities/TransplantRecord.js';

type MongoId = Binary | UUID | string;

export type MongoTransplantRecord = {
  transplantedAt: string;
  fromBedId: MongoId;
  fromLocationId?: MongoId;
  toBedId: MongoId;
  toLocationId?: MongoId;
};

export const toMongoTransplantRecord = (
  entry: TransplantRecordPrimitives
): MongoTransplantRecord => ({
  transplantedAt: entry.transplantedAt,
  fromBedId: toMongoId(entry.fromBedId),
  ...(entry.fromLocationId !== undefined && {
    fromLocationId: toMongoId(entry.fromLocationId)
  }),
  toBedId: toMongoId(entry.toBedId),
  ...(entry.toLocationId !== undefined && {
    toLocationId: toMongoId(entry.toLocationId)
  })
});

export const fromMongoTransplantRecord = (
  entry: MongoTransplantRecord
): TransplantRecordPrimitives => ({
  transplantedAt: entry.transplantedAt,
  fromBedId: fromMongoId(entry.fromBedId),
  ...(entry.fromLocationId !== undefined && {
    fromLocationId: fromMongoId(entry.fromLocationId)
  }),
  toBedId: fromMongoId(entry.toBedId),
  ...(entry.toLocationId !== undefined && {
    toLocationId: fromMongoId(entry.toLocationId)
  })
});
