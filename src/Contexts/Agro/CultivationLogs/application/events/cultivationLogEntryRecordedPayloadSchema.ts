import { z } from 'zod';

import { UuidValidator } from '../../../../shared/domain/valueObject/index.js';
import type { CultivationLogEntryRecordedPayload } from '../../domain/events/index.js';

// Bound to the producer's payload, so renaming the field there fails to compile
// here. It checks only what consumers read: an unread field that is malformed
// must not dead-letter an entry.
export const cultivationLogEntryRecordedPayloadSchema = z.object({
  ownerId: z.string().refine((id) => UuidValidator.isValid(id), {
    message: 'Expected ownerId to be a valid UUID'
  })
}) satisfies z.ZodType<Pick<CultivationLogEntryRecordedPayload, 'ownerId'>>;
