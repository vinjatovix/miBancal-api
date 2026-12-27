import {
  CLOSE_LIMIT_MS,
  closeWithin
} from '../../../src/apps/consumerWorker/closeWithin.js';
import { createError } from '../../../src/shared/errors/index.js';
import { deferred } from './__fixtures__/deferred.js';

describe('closeWithin', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('allows 15 seconds', () => {
    expect(CLOSE_LIMIT_MS).toBe(15_000);
  });

  it('ends with the close and leaves no timer', async () => {
    await expect(closeWithin(() => Promise.resolve())).resolves.toBeUndefined();

    expect(jest.getTimerCount()).toBe(0);
  });

  it('fails with the error of the close and leaves no timer', async () => {
    const failure = createError.test('cannot close');

    await expect(closeWithin(() => Promise.reject(failure))).rejects.toBe(
      failure
    );

    expect(jest.getTimerCount()).toBe(0);
  });

  it('fails when the close passes its limit, and ignores its later failure', async () => {
    const close = deferred();
    const outcome = closeWithin(() => close.promise).catch(
      (error: unknown) => error
    );

    await jest.advanceTimersByTimeAsync(CLOSE_LIMIT_MS - 1);
    expect(jest.getTimerCount()).toBe(1);
    await jest.advanceTimersByTimeAsync(1);

    await expect(outcome).resolves.toMatchObject({
      name: 'InternalServerError'
    });
    expect(jest.getTimerCount()).toBe(0);
    close.reject(createError.test('late failure'));
    await jest.advanceTimersByTimeAsync(0);
  });
});
