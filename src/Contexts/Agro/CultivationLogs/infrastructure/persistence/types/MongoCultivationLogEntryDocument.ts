import type { Binary, UUID } from 'mongodb';

import type {
  CultivationLogDetails,
  CultivationLogEntryPrimitives,
  TransplantDetails
} from '../../../domain/entities/types/index.js';

type MongoUuid = string | Binary | UUID;

export type MongoTransplantDetails = {
  fromBedId: MongoUuid;
  toBedId: MongoUuid;
};

export type MongoCultivationLogDetails =
  Exclude<CultivationLogDetails, TransplantDetails> | MongoTransplantDetails;

export type MongoCultivationLogEntryDocument = {
  _id: MongoUuid;
  userId: MongoUuid;
  scope: CultivationLogEntryPrimitives['scope'];
  bedId: MongoUuid;
  plantInstanceId?: MongoUuid;
  plantInstanceIds?: MongoUuid[];
  plantId?: MongoUuid;
  type: CultivationLogEntryPrimitives['type'];
  date: string;
  details?: MongoCultivationLogDetails;
  notes?: string;
  recordedAt: Date;
  bedName?: string | null;
  locationId?: MongoUuid | null;
  locationName?: string | null;
  originBedName?: string | null;
  cropsSnapshot?: Array<{ plantInstanceId: MongoUuid; plantId: MongoUuid }>;
  recordedBy?: string;
  originLocationId?: MongoUuid;
  originLocationName?: string;
  version?: number;
};
