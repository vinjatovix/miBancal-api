import { randomUUID } from 'node:crypto';

import { PlantInstanceTransplanted } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';

describe('PlantInstanceTransplanted', () => {
  const payload = {
    plantInstanceId: randomUUID(),
    ownerId: randomUUID(),
    fromBedId: randomUUID(),
    toBedId: randomUUID(),
    toSeedbed: true,
    transplantedAt: '2026-04-15',
    transplantedBy: 'gardener'
  };

  it('is named plant-instance.transplanted', () => {
    expect(PlantInstanceTransplanted.EVENT_NAME).toBe(
      'plant-instance.transplanted'
    );
    expect(new PlantInstanceTransplanted(payload).eventName).toBe(
      'plant-instance.transplanted'
    );
  });

  it('belongs to the moved crop and carries the move', () => {
    const event = new PlantInstanceTransplanted(payload);

    expect(event.aggregateId).toBe(payload.plantInstanceId);
    expect(event.payload).toEqual(payload);
  });

  it('takes the moment it happened when given', () => {
    const at = new Date('2026-04-15T10:00:00.000Z');

    expect(new PlantInstanceTransplanted(payload, at).occurredAt).toEqual(at);
  });
});
