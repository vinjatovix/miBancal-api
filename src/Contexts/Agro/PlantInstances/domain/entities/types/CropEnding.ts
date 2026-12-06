import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { CropEndReason, CycleEndReason } from './CropEndReason.js';

export type CropEnding =
  | { reason: CycleEndReason; on?: CalendarDate | undefined }
  | { reason: CropEndReason.MISTAKE };
