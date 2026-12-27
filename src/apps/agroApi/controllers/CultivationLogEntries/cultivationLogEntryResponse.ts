import type { ListedCultivationLogEntry } from '../../../../Contexts/Agro/CultivationLogs/application/useCases/ListCultivationLogEntries.js';
import type {
  CultivationLogDetails,
  CultivationLogEntryPrimitives,
  TransplantDetails
} from '../../../../Contexts/Agro/CultivationLogs/domain/entities/types/index.js';

type ShownEntry = Omit<CultivationLogEntryPrimitives, 'details'> & {
  details?: CultivationLogDetails | Partial<TransplantDetails>;
};

export type CultivationLogEntryResponse = Omit<
  ShownEntry,
  | 'userId'
  | 'recordedAt'
  | 'bedName'
  | 'locationId'
  | 'locationName'
  | 'originBedName'
  | 'originLocationId'
  | 'originLocationName'
  | 'version'
> & {
  recordedAt: string;
  bedName?: string;
  locationId?: string;
  locationName?: string;
  originBedName?: string;
};

export type ListedCultivationLogEntryResponse = CultivationLogEntryResponse &
  Pick<ListedCultivationLogEntry, 'permission'>;

export const toCultivationLogEntryResponse = ({
  userId: _owner,
  originLocationId: _originLocationId,
  originLocationName: _originLocationName,
  version: _version,
  recordedAt,
  bedName,
  locationId,
  locationName,
  originBedName,
  ...fields
}: ShownEntry): CultivationLogEntryResponse => ({
  ...fields,
  ...(bedName !== undefined && bedName !== null && { bedName }),
  ...(locationId !== undefined && locationId !== null && { locationId }),
  ...(locationName !== undefined && locationName !== null && { locationName }),
  ...(originBedName !== undefined &&
    originBedName !== null && { originBedName }),
  recordedAt: recordedAt.toISOString()
});

export const toListedCultivationLogEntryResponse = ({
  fields,
  permission
}: ListedCultivationLogEntry): ListedCultivationLogEntryResponse => ({
  ...toCultivationLogEntryResponse(fields),
  permission
});
