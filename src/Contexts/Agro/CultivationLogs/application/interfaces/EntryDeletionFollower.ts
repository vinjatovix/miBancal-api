import type { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';

export type EntryDeletion = {
  readonly entry: CultivationLogEntry;
  /** The person who deletes it, who may not be the owner of the log. */
  readonly userId: string;
  readonly actor: string;
  readonly at: Date;
};

/** What goes back to how it was before the entry, when a person asks for it. */
export interface EntryDeletionFollower {
  /**
   * Runs inside the unit of work of the deletion, after the entry is deleted,
   * and once per attempt of it.
   */
  follow(deletion: EntryDeletion): Promise<void>;
}
