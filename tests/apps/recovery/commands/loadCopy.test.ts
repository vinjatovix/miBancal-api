import { loadCopy } from '../../../../src/apps/recovery/commands/index.js';
import { LOSS_QUERIES } from '../../../../src/apps/recovery/lossQueries.js';
import { TargetNotEmptyException } from '../../../../src/Contexts/Backups/domain/index.js';
import { fakeTerminal } from '../__fixtures__/fakeTerminal.js';
import { COPY_NAME, fakeLoadDatabaseCopy } from '../__fixtures__/loadedCopy.js';

const TARGET = { host: 'new.example', database: 'agro' };
const CONFIRMATION = 'new.example/agro';

const buildHarness = (
  answers: string[],
  isInteractive = true,
  now = '2026-12-25T10:00:00.000Z'
) => {
  const steps: string[] = [];
  const terminal = fakeTerminal(answers, isInteractive);
  const loadDatabaseCopy = fakeLoadDatabaseCopy(steps);
  const assertTargetIsEmpty = jest.fn(() => Promise.resolve());

  return {
    steps,
    terminal,
    loadDatabaseCopy,
    assertTargetIsEmpty,
    run: () =>
      loadCopy(
        {
          loadDatabaseCopy,
          copyLoader: { assertTargetIsEmpty },
          target: TARGET,
          terminal,
          clock: () => new Date(now)
        },
        COPY_NAME
      )
  };
};

describe('loadCopy', () => {
  it('loads the copy once the owner types the target', async () => {
    const { steps, terminal, loadDatabaseCopy, run } = buildHarness([
      CONFIRMATION
    ]);

    await expect(run()).resolves.toBe(0);

    expect(steps).toEqual(['load']);
    expect(loadDatabaseCopy.execute).toHaveBeenCalledWith(
      expect.objectContaining({ copyName: COPY_NAME })
    );
    expect(terminal.printed.slice(0, 3)).toEqual([
      `Copy: ${COPY_NAME}`,
      'Made at (UTC): 2026-12-25T03:15:00.000Z',
      'By the version 2.1.0 of the application, from MongoDB 8.0.40'
    ]);
    expect(terminal.text()).toContain(
      'users: 3 of 4 documents, 2 of 3 indexes'
    );
    expect(terminal.text()).toContain('Total: 2 collections, 8 documents');
  });

  it('ends with the queries for what the copy does not hold', async () => {
    const { terminal, run } = buildHarness([CONFIRMATION]);

    await run();

    for (const { query } of LOSS_QUERIES) {
      expect(terminal.printed).toContain(query);
    }
    expect(terminal.printed).toContain(
      'Start of the time range, in UTC: 2026-12-25T03:15:00.000Z'
    );
    expect(terminal.text()).not.toContain('WARNING');
  });

  it('warns when the logs do not reach the date of the copy', async () => {
    const { terminal, run } = buildHarness(
      [CONFIRMATION],
      true,
      '2027-01-09T03:15:00.000Z'
    );

    await run();

    expect(terminal.printed.at(-1)).toMatch(/^WARNING.*14 days/);
  });

  it.each(['agro', 'old.example/agro', ''])(
    'writes nothing when the owner types "%s"',
    async (answer) => {
      const { steps, run } = buildHarness([answer]);

      await expect(run()).rejects.toThrow(/Nothing was written/);
      expect(steps).toEqual([]);
    }
  );

  it('refuses a target with collections before it downloads the copy', async () => {
    const { loadDatabaseCopy, assertTargetIsEmpty, run } = buildHarness([
      CONFIRMATION
    ]);
    assertTargetIsEmpty.mockRejectedValue(new TargetNotEmptyException());

    await expect(run()).rejects.toBeInstanceOf(TargetNotEmptyException);
    expect(loadDatabaseCopy.execute).not.toHaveBeenCalled();
  });

  it('refuses to run without a terminal', async () => {
    const { assertTargetIsEmpty, loadDatabaseCopy, run } = buildHarness(
      [CONFIRMATION],
      false
    );

    await expect(run()).rejects.toThrow(/terminal/);
    expect(assertTargetIsEmpty).not.toHaveBeenCalled();
    expect(loadDatabaseCopy.execute).not.toHaveBeenCalled();
  });
});
