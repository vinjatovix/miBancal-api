/** The invitation requests of each account in the last 24 hours. */
export interface InvitationQuotaRepository {
  /**
   * Counts a request made at `at` and answers whether the limit admits it. A
   * refused request writes nothing. It never joins the active unit of work, so
   * a later refusal does not give the request back.
   */
  admitRequest(accountId: string, at: Date): Promise<boolean>;
}
