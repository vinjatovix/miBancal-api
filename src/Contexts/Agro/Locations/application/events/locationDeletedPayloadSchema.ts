import { z } from 'zod';

import { UuidValidator } from '../../../../shared/domain/valueObject/index.js';
import type { LocationDeletedPayload } from '../../domain/events/index.js';

// Bound to the producer's payload, so renaming a field there fails to compile
// here instead of dead-lettering every location deletion.
export const locationDeletedPayloadSchema = z.object({
  ownerId: z.string().refine((id) => UuidValidator.isValid(id), {
    message: 'Expected ownerId to be a valid UUID'
  }),
  deletedBy: z.string().min(1)
}) satisfies z.ZodType<Pick<LocationDeletedPayload, 'ownerId' | 'deletedBy'>>;
