import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';

export type PrickedOutCrop = {
  readonly id: string;
  readonly plantId: string;
  readonly fromBedId: string;
  readonly toBedId: string;
  readonly on?: CalendarDate | undefined;
};

export type PrickingOutReport = {
  readonly ownerId: string;
  readonly actor: string;
  readonly at: Date;
  readonly on: CalendarDate;
  readonly crops: readonly PrickedOutCrop[];
};

export interface PrickingOutLog {
  record(report: PrickingOutReport): Promise<void>;
}
