/** One read per call, and none for an empty set; unknown accounts are left out. */
export interface AccountNameReader {
  /** Usernames by account id. */
  usernamesOf(
    accountIds: readonly string[]
  ): Promise<ReadonlyMap<string, string>>;
  /** Emails by account id, read inside the active unit of work. */
  emailsOf(accountIds: readonly string[]): Promise<ReadonlyMap<string, string>>;
}
