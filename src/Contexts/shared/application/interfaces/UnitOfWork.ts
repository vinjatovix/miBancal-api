/**
 * Groups repository writes so they are applied all together or not at all.
 * Use cases do every read and rule check before `run` and only write inside
 * `work`, one write at a time. The exception is a read that MUST see the state
 * of the transaction, as those of the reminders of a transplanted crop: it
 * happens inside `work`, and each attempt builds its aggregates again.
 */
export interface UnitOfWork {
  /**
   * Runs `work` so that every repository write it makes is applied all
   * together or not at all. `work` may run more than once (retries), so it
   * must not depend on side effects of a previous attempt. Errors thrown by
   * `work` abort the unit and are rethrown.
   */
  run<T>(work: () => Promise<T>): Promise<T>;
}
