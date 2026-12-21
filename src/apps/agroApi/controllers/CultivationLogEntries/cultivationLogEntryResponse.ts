import type { CultivationLogEntry } from '../../../../Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryPrimitives } from '../../../../Contexts/Agro/CultivationLogs/domain/entities/types/index.js';

export type CultivationLogEntryResponse = Omit<
  CultivationLogEntryPrimitives,
  'userId' | 'recordedAt'
> & {
  recordedAt: string;
};

export const toCultivationLogEntryResponse = (
  entry: CultivationLogEntry
): CultivationLogEntryResponse => {
  const { userId: _owner, recordedAt, ...fields } = entry.toPrimitives();

  return {
    ...fields,
    recordedAt: recordedAt.toISOString()
  };
};
