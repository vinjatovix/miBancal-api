/** The records that an editor can create or change in the garden of another person. */
export const AUDITED_RECORD_KINDS = [
  'locations',
  'greenhouses',
  'beds',
  'crops',
  'reminders',
  'cultivationLogEntries'
] as const;

export type AuditedRecordKind = (typeof AUDITED_RECORD_KINDS)[number];

/** Takes the name of an erased person out of the records that others keep. */
export interface AuthorEraser {
  /**
   * Replaces `username` with the mark of an erased author in at most `limit`
   * records of `kind`, in any state, and answers how many changed. Each one
   * gets a new version and keeps its dates. Joins the active unit of work, if
   * any.
   */
  eraseBatch(
    kind: AuditedRecordKind,
    username: string,
    limit: number
  ): Promise<number>;

  /** Whether any record still names `username`. */
  namesAny(username: string): Promise<boolean>;
}
