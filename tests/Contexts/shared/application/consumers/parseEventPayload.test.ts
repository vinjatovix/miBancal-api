import { v7 as uuidv7 } from 'uuid';
import { z } from 'zod';

import { parseEventPayload } from '../../../../../src/Contexts/shared/application/consumers/index.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { KafkaDomainEventEnvelope } from '../../../../../src/Contexts/shared/domain/events/index.js';
import { random } from '../../../shared/fixtures/random.js';

const schema = z.object({ ownerId: z.uuid(), count: z.number() });

const envelopeWith = (
  payload: Record<string, unknown>
): KafkaDomainEventEnvelope => ({
  eventId: uuidv7(),
  eventName: 'thing.happened',
  aggregateId: random.uuid(),
  occurredAt: '2026-12-08T10:15:30.000Z',
  payload
});

describe('parseEventPayload', () => {
  it('returns the fields the schema reads from a valid payload', () => {
    const ownerId = random.uuid();
    const envelope = envelopeWith({ ownerId, count: 2 });

    const result = parseEventPayload(schema, envelope);

    expect(result).toEqual({ ownerId, count: 2 });
  });

  it('rejects a payload the schema refuses with an invalid argument exception naming each bad field', () => {
    const envelope = envelopeWith({ ownerId: 'nobody' });

    let caught: InvalidArgumentException | undefined;
    try {
      parseEventPayload(schema, envelope);
    } catch (error: unknown) {
      if (error instanceof InvalidArgumentException) {
        caught = error;
      }
    }

    expect(caught).toBeInstanceOf(InvalidArgumentException);
    expect(caught?.message).toBe(
      `Malformed ${envelope.eventName} payload for event ${envelope.eventId}`
    );
    expect(
      Object.keys(caught?.errors ?? {}).sort((a, b) => a.localeCompare(b))
    ).toEqual(['count', 'ownerId']);
  });
});
