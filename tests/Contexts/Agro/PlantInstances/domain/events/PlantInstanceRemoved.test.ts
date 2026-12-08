import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceRemoved } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { derivePartitionKey } from '../../../../../../src/Contexts/shared/application/outbox/index.js';
import { random } from '../../../../shared/fixtures/random.js';

describe('PlantInstanceRemoved', () => {
  const removedAt = new Date('2026-12-08T10:15:30.000Z');
  const payload = {
    plantInstanceId: random.uuid(),
    ownerId: random.uuid(),
    bedId: random.uuid(),
    reason: CropEndReason.HARVESTED,
    removedAt: removedAt.toISOString(),
    removedBy: 'gardener'
  };

  it('is named plant-instance.removed', () => {
    expect(PlantInstanceRemoved.EVENT_NAME).toBe('plant-instance.removed');
    expect(new PlantInstanceRemoved(payload).eventName).toBe(
      'plant-instance.removed'
    );
  });

  it('belongs to the removed crop and carries its bed, who removed it, when and why', () => {
    const event = new PlantInstanceRemoved(payload, removedAt);

    expect(event.aggregateId).toBe(payload.plantInstanceId);
    expect(event.payload).toEqual(payload);
    expect(event.occurredAt).toEqual(removedAt);
  });

  it('is routed to the partition of the removed crop', () => {
    const event = new PlantInstanceRemoved(payload, removedAt);

    expect(
      derivePartitionKey({
        eventId: event.eventId,
        eventName: event.eventName,
        aggregateId: random.uuid(),
        occurredAt: event.occurredAt,
        payload: event.payload,
        createdAt: removedAt
      })
    ).toBe(payload.plantInstanceId);
  });
});
