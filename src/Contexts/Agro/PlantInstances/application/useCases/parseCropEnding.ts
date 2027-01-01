import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import {
  CropEndReason,
  type CropEnding,
  isPresenceEnd,
  type RemovalReason
} from '../../domain/entities/types/index.js';

export type CropEndingInput = {
  reason: RemovalReason;
  endedAt?: string;
};

export const parseCropEnding = ({
  reason,
  endedAt
}: CropEndingInput): CropEnding =>
  isPresenceEnd(reason) && reason !== CropEndReason.THINNED
    ? { reason }
    : {
        reason,
        ...(endedAt !== undefined && {
          on: CalendarDate.parse(endedAt, 'endedAt')
        })
      };
