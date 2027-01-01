import { waitUnlessAborted } from '../../../src/apps/consumerWorker/abortableWait.js';

const ONE_HOUR_MS = 3_600_000;
const SHORT_DELAY_MS = 50;
const TIMER_TOLERANCE_MS = 2;

describe('waitUnlessAborted', () => {
  it('ends after its delay', async () => {
    const startedAt = performance.now();

    await waitUnlessAborted(SHORT_DELAY_MS, new AbortController().signal);

    expect(performance.now() - startedAt).toBeGreaterThanOrEqual(
      SHORT_DELAY_MS - TIMER_TOLERANCE_MS
    );
  });

  it('ends without error as soon as its signal aborts', async () => {
    const abort = new AbortController();
    const waiting = waitUnlessAborted(ONE_HOUR_MS, abort.signal);

    abort.abort();

    await expect(waiting).resolves.toBeUndefined();
  });

  it('does not wait for a signal that aborted before', async () => {
    await expect(
      waitUnlessAborted(ONE_HOUR_MS, AbortSignal.abort())
    ).resolves.toBeUndefined();
  });
});
