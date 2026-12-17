import { DomainEvent } from '../../../../shared/domain/events/index.js';

export interface LocationDeletedPayload {
  readonly locationId: string;
  readonly ownerId: string;
  readonly deletedBy: string;
  readonly occurredAt: string;
}

export class LocationDeleted extends DomainEvent<LocationDeletedPayload> {
  public static readonly EVENT_NAME = 'location.deleted';

  constructor(payload: LocationDeletedPayload) {
    super({
      aggregateId: payload.locationId,
      eventName: LocationDeleted.EVENT_NAME,
      payload,
      occurredAt: new Date(payload.occurredAt)
    });
  }
}
