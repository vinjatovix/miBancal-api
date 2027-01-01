import { z } from 'zod';

import { UuidValidator } from '../../../../shared/domain/valueObject/index.js';
import { CropEndReason } from '../../domain/entities/types/index.js';
import type { PlantInstanceRemovedPayload } from '../../domain/events/index.js';

// Removals staged before the payload named the bed lack `bedId`; only the bed
// emptying consumer needs it, so only this schema dead-letters them.
export const plantInstanceRemovedFromBedPayloadSchema = z.object({
  ownerId: z.string().refine((id) => UuidValidator.isValid(id), {
    message: 'Expected ownerId to be a valid UUID'
  }),
  bedId: z.string().refine((id) => UuidValidator.isValid(id), {
    message: 'Expected bedId to be a valid UUID'
  }),
  reason: z.enum(CropEndReason).optional()
}) satisfies z.ZodType<
  Pick<PlantInstanceRemovedPayload, 'ownerId' | 'bedId'> & {
    reason?: CropEndReason | undefined;
  }
>;
