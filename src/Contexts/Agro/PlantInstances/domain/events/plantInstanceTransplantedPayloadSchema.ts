import { z } from 'zod';

import { UuidValidator } from '../../../../shared/domain/valueObject/index.js';
import type { PlantInstanceTransplantedPayload } from './PlantInstanceTransplanted.js';

// Bound to the producer's payload, so renaming a field there fails to compile
// here instead of dead-lettering every move. Only the fields the consumer
// reads are checked, so an unread field never dead-letters a move.
export const plantInstanceTransplantedPayloadSchema = z.object({
  ownerId: z.string().refine((id) => UuidValidator.isValid(id), {
    message: 'Expected ownerId to be a valid UUID'
  }),
  fromBedId: z.string().refine((id) => UuidValidator.isValid(id), {
    message: 'Expected fromBedId to be a valid UUID'
  })
}) satisfies z.ZodType<
  Pick<PlantInstanceTransplantedPayload, 'ownerId' | 'fromBedId'>
>;
