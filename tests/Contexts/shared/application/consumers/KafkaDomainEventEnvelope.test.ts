import { v4 as uuidv4, v7 as uuidv7 } from 'uuid';

import { kafkaDomainEventEnvelopeSchema } from '../../../../../src/Contexts/shared/application/consumers/index.js';

const envelopeWith = (
  overrides: Record<string, unknown> = {}
): Record<string, unknown> => ({
  eventId: uuidv7(),
  eventName: 'plant.liked',
  aggregateId: uuidv4(),
  occurredAt: new Date().toISOString(),
  payload: {
    plantId: uuidv4(),
    userId: uuidv4(),
    likedAt: new Date().toISOString()
  },
  ...overrides
});

describe('kafkaDomainEventEnvelopeSchema', () => {
  it('accepts a valid domain event envelope with UUIDv7 eventId', () => {
    const validEnvelope = envelopeWith();

    const parsed = kafkaDomainEventEnvelopeSchema.parse(validEnvelope);

    expect(parsed).toEqual(validEnvelope);
  });

  it.each([
    ['eventId is not a UUIDv7', () => ({ eventId: uuidv4() })],
    ['aggregateId is not a UUID', () => ({ aggregateId: 'non-uuid' })],
    [
      'occurredAt is not a valid ISO date',
      () => ({ occurredAt: 'not-a-date' })
    ],
    ['eventName is empty', () => ({ eventName: '' })]
  ])('rejects an envelope when %s', (_, mutate) => {
    const invalidEnvelope = envelopeWith(mutate());

    expect(() =>
      kafkaDomainEventEnvelopeSchema.parse(invalidEnvelope)
    ).toThrow();
  });

  it('accepts an envelope with additional payload attributes', () => {
    const validEnvelope = envelopeWith({
      eventName: 'plant.unliked',
      payload: { plantId: uuidv4(), customAttribute: 'extra-info' }
    });

    const parsed = kafkaDomainEventEnvelopeSchema.parse(validEnvelope);

    expect(parsed.payload).toHaveProperty('customAttribute', 'extra-info');
  });

  it('keeps causationId when it is a valid UUIDv7', () => {
    const causationId = uuidv7();
    const envelope = envelopeWith({ causationId });

    const parsed = kafkaDomainEventEnvelopeSchema.parse(envelope);

    expect(parsed.causationId).toBe(causationId);
  });

  it('parses successfully when causationId is absent', () => {
    const envelope = envelopeWith();

    const parsed = kafkaDomainEventEnvelopeSchema.parse(envelope);

    expect(parsed.causationId).toBeUndefined();
  });

  it('rejects an envelope when causationId is not a UUIDv7', () => {
    const invalidEnvelope = envelopeWith({ causationId: uuidv4() });

    const result = kafkaDomainEventEnvelopeSchema.safeParse(invalidEnvelope);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['causationId']
    ]);
  });
});
