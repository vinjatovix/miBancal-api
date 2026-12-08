import { DomainEvent } from '../../../../shared/domain/events/index.js';
import type { CropEndReason } from '../entities/types/CropEndReason.js';

export interface PlantInstanceRemovedPayload {
  readonly plantInstanceId: string;
  readonly ownerId: string;
  readonly bedId: string;
  readonly reason: CropEndReason;
  readonly removedAt: string;
  readonly removedBy: string;
}

export class PlantInstanceRemoved extends DomainEvent<PlantInstanceRemovedPayload> {
  public static readonly EVENT_NAME = 'plant-instance.removed';

  constructor(payload: PlantInstanceRemovedPayload, occurredAt?: Date) {
    super({
      aggregateId: payload.plantInstanceId,
      eventName: PlantInstanceRemoved.EVENT_NAME,
      payload,
      ...(occurredAt !== undefined && { occurredAt })
    });
  }
}
