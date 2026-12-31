import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';

export type LoggedCropMove = {
  readonly id: string;
  readonly plantId: string;
  readonly fromBedId: string;
  readonly toBedId: string;
  readonly toSeedbed: boolean;
};

export type CropMoveReport = {
  readonly ownerId: string;
  readonly actor: string;
  readonly at: Date;
  readonly on: CalendarDate;
  readonly crops: readonly LoggedCropMove[];
};

export interface CropMoveLog {
  record(report: CropMoveReport): Promise<void>;
}
