import { DomainConflictException } from '../errors/index.js';

export class EventAlreadyClaimedException extends DomainConflictException {
  public readonly consumer: string;
  public readonly eventId: string;

  constructor(consumer: string, eventId: string) {
    super(`Event ${eventId} is already claimed by consumer ${consumer}`);
    this.consumer = consumer;
    this.eventId = eventId;
  }
}
