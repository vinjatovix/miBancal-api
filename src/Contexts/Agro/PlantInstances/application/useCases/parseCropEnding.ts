import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import {
  type CropEndReason,
  type CropEnding,
  isPresenceEnd
} from '../../domain/entities/types/index.js';

export type CropEndingInput = {
  reason: CropEndReason;
  endedAt?: string;
};

export const parseCropEnding = ({
  reason,
  endedAt
}: CropEndingInput): CropEnding =>
  isPresenceEnd(reason)
    ? { reason }
    : {
        reason,
        ...(endedAt !== undefined && {
          on: CalendarDate.parse(endedAt, 'endedAt')
        })
      };
