import type { OutboxRecord } from './OutboxRecord.js';

export interface EventForwarder {
  /**
   * Resolves when the broker acknowledged the event. Rejects with
   * `EventRefusedError` when the broker is reachable and does not take this
   * event, so the others can still be sent. Any other rejection means that the
   * broker is unavailable.
   */
  forward(record: OutboxRecord): Promise<void>;
}
