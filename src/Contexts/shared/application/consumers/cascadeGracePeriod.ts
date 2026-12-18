/**
 * Outlasts the consumer's retry ladder (5 s + 30 s + 5 min by default; the
 * consumer config rejects longer ones), so the sweep only takes over items the
 * cascade gave up on, never one still in flight.
 */
export const CASCADE_GRACE_PERIOD_MS = 10 * 60 * 1000;
