import { z } from 'zod';

import { UuidValidator } from '../../../../shared/domain/valueObject/index.js';
import type { PlantInstanceRemovedPayload } from '../../domain/events/index.js';

// Bound to the producer's payload, so renaming a field there fails to compile
// here instead of dead-lettering every crop removal. Only the fields the
// consumer reads are checked, so an unread field never dead-letters a removal.
export const plantInstanceRemovedPayloadSchema = z.object({
  ownerId: z.string().refine((id) => UuidValidator.isValid(id), {
    message: 'Expected ownerId to be a valid UUID'
  })
}) satisfies z.ZodType<Pick<PlantInstanceRemovedPayload, 'ownerId'>>;
