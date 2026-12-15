import type { Binary, UUID } from 'mongodb';

import type { GreenhousePrimitives } from '../../../domain/entities/types/GreenhousePrimitives.js';

export type MongoGreenhouseDocument = Omit<
  GreenhousePrimitives,
  'id' | 'userId' | 'locationId'
> & {
  _id: string | Binary | UUID;
  userId: string | Binary | UUID;
  locationId: string | Binary | UUID;
};
