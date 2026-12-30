import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import {
  type CycleEndReason,
  isPresenceEnd,
  type PresenceEndReason
} from './CropEndReason.js';

export type CycleEnding = {
  reason: CycleEndReason;
  on?: CalendarDate | undefined;
};

export type PresenceEnding = {
  reason: PresenceEndReason;
  on?: CalendarDate | undefined;
};

export type CropEnding = CycleEnding | PresenceEnding;

export const isPresenceEnding = (
  ending: CropEnding
): ending is PresenceEnding => isPresenceEnd(ending.reason);
