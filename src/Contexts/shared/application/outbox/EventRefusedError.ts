export class EventRefusedError extends Error {
  constructor(
    public readonly eventId: string,
    cause: unknown
  ) {
    super('The broker refused the event', { cause });
    this.name = 'EventRefusedError';
    Error.captureStackTrace?.(this, new.target);
  }
}
