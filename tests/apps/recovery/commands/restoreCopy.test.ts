import { restoreCopy } from '../../../../src/apps/recovery/commands/index.js';
import { fakeServer } from '../__fixtures__/fakeServer.js';
import { fakeTerminal } from '../__fixtures__/fakeTerminal.js';
import { COPY_NAME, fakeLoadDatabaseCopy } from '../__fixtures__/loadedCopy.js';

const TARGET = { host: 'localhost:27017', database: 'agro_restore' };

const buildHarness = (answers: string[] = [], isInteractive = true) => {
  const steps: string[] = [];
  const server = fakeServer(['agro', 'agro_restore'], steps);
  const terminal = fakeTerminal(answers, isInteractive);
  const loadDatabaseCopy = fakeLoadDatabaseCopy(steps);

  return {
    steps,
    server,
    terminal,
    loadDatabaseCopy,
    run: (copyName?: string) =>
      restoreCopy(
        {
          loadDatabaseCopy,
          DBClient: server.asClient,
          target: TARGET,
          terminal
        },
        copyName
      )
  };
};

describe('restoreCopy', () => {
  it('replaces only the restored database, after the copy is verified', async () => {
    const { steps, server, run } = buildHarness();

    await expect(run()).resolves.toBe(0);

    expect(steps).toEqual(['drop agro_restore', 'load']);
    expect(server.names.has('agro')).toBe(true);
  });

  it('prints the name and the date of the copy, and what it loaded', async () => {
    const { terminal, loadDatabaseCopy, run } = buildHarness();

    await run(COPY_NAME);

    expect(loadDatabaseCopy.execute).toHaveBeenCalledWith(
      expect.objectContaining({ copyName: COPY_NAME })
    );
    expect(terminal.text()).toContain(COPY_NAME);
    expect(terminal.text()).toContain('2026-12-25T03:15:00.000Z');
    expect(terminal.text()).toContain(
      'users: 3 of 4 documents, 2 of 3 indexes'
    );
    expect(terminal.text()).toContain('Total: 2 collections, 8 documents');
  });

  it('keeps the previous restored data when the copy cannot be verified', async () => {
    const { steps, loadDatabaseCopy, run } = buildHarness();
    const refusal = new TypeError('damaged');
    loadDatabaseCopy.execute.mockRejectedValue(refusal);

    await expect(run()).rejects.toBe(refusal);
    expect(steps).toEqual([]);
  });

  it.each(['yes', ' YES '])(
    'deletes the restored data when the owner answers "%s"',
    async (answer) => {
      const { steps, run } = buildHarness([answer]);

      await run();

      expect(steps).toEqual(['drop agro_restore', 'load', 'drop agro_restore']);
    }
  );

  it.each([[['no']], [['']], [[]]])(
    'keeps the restored data after the answer %j, and says how to delete it',
    async (answers) => {
      const { steps, terminal, run } = buildHarness(answers);

      await run();

      expect(steps).toEqual(['drop agro_restore', 'load']);
      expect(terminal.text()).toContain('npm run backup:delete-restored');
    }
  );

  it('asks nothing without a terminal', async () => {
    const { terminal, run } = buildHarness([], false);

    await expect(run()).resolves.toBe(0);

    expect(terminal.questions).toEqual([]);
    expect(terminal.text()).toContain('npm run backup:delete-restored');
  });
});
