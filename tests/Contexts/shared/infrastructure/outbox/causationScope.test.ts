import {
  currentCausationId,
  runWithCausation
} from '../../../../../src/Contexts/shared/infrastructure/outbox/causationScope.js';

describe('causationScope', () => {
  it('returns undefined outside any causation scope', () => {
    expect(currentCausationId()).toBeUndefined();
  });

  it('returns the causation id inside runWithCausation across awaits', async () => {
    const eventId = '0193a000-0000-7000-8000-000000000001';

    const observed = await runWithCausation(eventId, async () => {
      await Promise.resolve();
      const before = currentCausationId();
      await new Promise((resolve) => {
        setTimeout(resolve, 5);
      });
      const after = currentCausationId();
      return { before, after };
    });

    expect(observed).toEqual({ before: eventId, after: eventId });
  });

  it('restores the outer causation id when a nested scope ends', async () => {
    const outerId = '0193a000-0000-7000-8000-000000000001';
    const innerId = '0193a000-0000-7000-8000-000000000002';

    const sequence: Array<string | undefined> = [];

    await runWithCausation(outerId, async () => {
      sequence.push(currentCausationId());

      await runWithCausation(innerId, async () => {
        await Promise.resolve();
        sequence.push(currentCausationId());
      });

      sequence.push(currentCausationId());
    });

    expect(sequence).toEqual([outerId, innerId, outerId]);
  });

  it('restores the outer causation id when operation rejects', async () => {
    const eventId = '0193a000-0000-7000-8000-000000000001';
    const failure = new Error('Scope failure');

    await expect(
      runWithCausation(eventId, async () => {
        expect(currentCausationId()).toBe(eventId);
        await Promise.resolve();
        throw failure;
      })
    ).rejects.toBe(failure);

    expect(currentCausationId()).toBeUndefined();
  });
});
