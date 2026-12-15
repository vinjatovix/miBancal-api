import type { z } from 'zod';

import { InvalidArgumentException } from '../../domain/errors/index.js';
import type { KafkaDomainEventEnvelope } from './KafkaDomainEventEnvelope.js';

export const parseEventPayload = <TPayload>(
  schema: z.ZodType<TPayload>,
  envelope: KafkaDomainEventEnvelope
): TPayload => {
  const parsed = schema.safeParse(envelope.payload);
  if (parsed.success) return parsed.data;

  throw new InvalidArgumentException(
    `Malformed ${envelope.eventName} payload for event ${envelope.eventId}`,
    Object.fromEntries(
      parsed.error.issues.map((issue) => [
        issue.path.map(String).join('.'),
        issue.message
      ])
    )
  );
};
