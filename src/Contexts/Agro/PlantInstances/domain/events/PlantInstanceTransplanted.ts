import { DomainEvent } from '../../../../shared/domain/events/index.js';

export interface PlantInstanceTransplantedPayload {
  readonly plantInstanceId: string;
  readonly ownerId: string;
  readonly fromBedId: string;
  readonly toBedId: string;
  readonly toSeedbed: boolean;
  readonly transplantedAt: string;
  readonly transplantedBy: string;
}

export class PlantInstanceTransplanted extends DomainEvent<PlantInstanceTransplantedPayload> {
  public static readonly EVENT_NAME = 'plant-instance.transplanted';

  constructor(payload: PlantInstanceTransplantedPayload, occurredAt?: Date) {
    super({
      aggregateId: payload.plantInstanceId,
      eventName: PlantInstanceTransplanted.EVENT_NAME,
      payload,
      ...(occurredAt !== undefined && { occurredAt })
    });
  }
}
