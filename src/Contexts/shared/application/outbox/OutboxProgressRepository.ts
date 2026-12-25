import type { ResumeToken } from 'mongodb';

export interface OutboxProgress {
  resumeToken?: ResumeToken;
  lastForwardedId?: string;
}

export interface LoadedOutboxProgress extends OutboxProgress {
  /**
   * The saved position belongs to an outbox that no longer exists, so it is not
   * given. MongoDB would accept it and never send an event.
   */
  isPositionOfOtherCollection?: true;
}

export interface OutboxProgressRepository {
  load(): Promise<LoadedOutboxProgress>;
  save(progress: OutboxProgress): Promise<void>;
  /** Forgets the position and keeps the last forwarded event. */
  discard(): Promise<void>;
}
