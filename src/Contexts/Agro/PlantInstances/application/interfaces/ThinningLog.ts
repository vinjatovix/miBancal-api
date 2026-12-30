import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';

export type ThinnedCrop = {
  readonly id: string;
  readonly plantId: string;
  readonly endedAt: CalendarDate;
  readonly bedId?: string | undefined;
};

export type ThinningReport = {
  readonly ownerId: string;
  readonly actor: string;
  readonly at: Date;
  readonly bedId: string;
  readonly crops: readonly ThinnedCrop[];
};

export interface ThinningLog {
  record(report: ThinningReport): Promise<void>;
}
