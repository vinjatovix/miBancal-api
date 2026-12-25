import type { CultivationLogEntry } from '../../../../Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryPrimitives } from '../../../../Contexts/Agro/CultivationLogs/domain/entities/types/index.js';

export type CultivationLogEntryResponse = Omit<
  CultivationLogEntryPrimitives,
  | 'userId'
  | 'recordedAt'
  | 'bedName'
  | 'locationId'
  | 'locationName'
  | 'originBedName'
> & {
  recordedAt: string;
  bedName?: string;
  locationId?: string;
  locationName?: string;
  originBedName?: string;
};

export const toCultivationLogEntryResponse = (
  entry: CultivationLogEntry
): CultivationLogEntryResponse => {
  const {
    userId: _owner,
    recordedAt,
    bedName,
    locationId,
    locationName,
    originBedName,
    ...fields
  } = entry.toPrimitives();

  return {
    ...fields,
    ...(bedName !== undefined && bedName !== null && { bedName }),
    ...(locationId !== undefined && locationId !== null && { locationId }),
    ...(locationName !== undefined &&
      locationName !== null && { locationName }),
    ...(originBedName !== undefined &&
      originBedName !== null && { originBedName }),
    recordedAt: recordedAt.toISOString()
  };
};
