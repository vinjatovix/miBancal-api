import type { OutboxTailerStatus } from './OutboxTailerStatus.js';

export interface OutboxTailer {
  start(): Promise<void>;
  stop(): Promise<void>;
  status(): OutboxTailerStatus;
  /**
   * Discards the saved position if the stream was opened from it and has
   * received nothing since: the position may be the cause of the silence.
   */
  discardUnprovenPosition(): Promise<void>;
}
