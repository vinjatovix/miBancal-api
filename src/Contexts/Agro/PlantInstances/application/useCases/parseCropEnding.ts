import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import {
  CropEndReason,
  type CropEnding
} from '../../domain/entities/types/index.js';

export type CropEndingInput = {
  reason: CropEndReason;
  endedAt?: string;
};

export const parseCropEnding = ({
  reason,
  endedAt
}: CropEndingInput): CropEnding =>
  reason === CropEndReason.MISTAKE
    ? { reason }
    : {
        reason,
        ...(endedAt !== undefined && {
          on: CalendarDate.parse(endedAt, 'endedAt')
        })
      };
