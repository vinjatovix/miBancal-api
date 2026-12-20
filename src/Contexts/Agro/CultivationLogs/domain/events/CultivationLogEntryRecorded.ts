import { DomainEvent } from '../../../../shared/domain/events/index.js';
import type { CultivationLogType } from '../entities/types/CultivationLogType.js';

export interface CultivationLogEntryRecordedPayload {
  readonly cultivationLogEntryId: string;
  readonly ownerId: string;
  readonly bedId: string;
  /** Only for work on one crop; absent, never `null`, for work on a bed. */
  readonly plantInstanceId?: string;
  readonly type: CultivationLogType;
  /** Day of the work (`YYYY-MM-DD`). */
  readonly date: string;
}

export class CultivationLogEntryRecorded extends DomainEvent<CultivationLogEntryRecordedPayload> {
  public static readonly EVENT_NAME = 'cultivation-log-entry.recorded';

  constructor(payload: CultivationLogEntryRecordedPayload, recordedAt: Date) {
    super({
      aggregateId: payload.cultivationLogEntryId,
      eventName: CultivationLogEntryRecorded.EVENT_NAME,
      payload,
      occurredAt: recordedAt
    });
  }
}
