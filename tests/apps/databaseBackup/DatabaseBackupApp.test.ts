import type { MongoClient } from 'mongodb';

import type { DatabaseBackupContainer } from '../../../src/apps/databaseBackup/container.js';
import { DatabaseBackupApp } from '../../../src/apps/databaseBackup/DatabaseBackupApp.js';
import {
  type MakeDatabaseCopyRequest,
  untilAborted
} from '../../../src/Contexts/Backups/application/index.js';
import {
  CopyNotStoredException,
  CopyRunFailedException,
  type CopyRunStage
} from '../../../src/Contexts/Backups/domain/index.js';
import {
  everythingLogged,
  fakeLogger
} from '../../Contexts/shared/infrastructure/mailer/fakeLogger.js';
import { mongoServerError } from '../../shared/infrastructure/persistence/mongo/mongoDriverErrors.js';
import { databaseBackupConfig } from './__fixtures__/databaseBackupConfig.js';

const LIMIT_MS = 60_000;
const CLOSE_LIMIT_MS = 5_000;

const never = (): Promise<never> => new Promise(() => undefined);

const buildHarness = ({ dryRun = false }: { dryRun?: boolean } = {}) => {
  const connect = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
  const close = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
  const dispose = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
  const execute = jest
    .fn<Promise<void>, [MakeDatabaseCopyRequest]>()
    .mockResolvedValue(undefined);
  const createClient = jest.fn(
    (_uri: string): MongoClient =>
      ({
        connect,
        close
      }) as unknown as MongoClient
  );
  const buildContainer = jest.fn(
    (): DatabaseBackupContainer =>
      ({
        resolve: () => ({ execute }),
        dispose
      }) as unknown as DatabaseBackupContainer
  );
  const logger = fakeLogger();
  const app = new DatabaseBackupApp({
    logger,
    databaseBackupConfig: databaseBackupConfig({ runMaxDurationMs: LIMIT_MS }),
    dryRun,
    createClient,
    buildContainer
  });

  /** As the service does: the stage never ends by itself. */
  const hangAt = (stage: CopyRunStage): void => {
    execute.mockImplementation(async ({ signal }) => {
      try {
        await untilAborted(signal, never);
      } catch (error: unknown) {
        throw new CopyRunFailedException(stage, error);
      }
    });
  };

  return {
    app,
    connect,
    close,
    dispose,
    execute,
    createClient,
    logger,
    hangAt
  };
};

describe('DatabaseBackupApp', () => {
  beforeEach(() => {
    jest.useFakeTimers({
      doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask']
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each([true, false])(
    'makes the copy, closes and succeeds, with a dry run %s',
    async (dryRun) => {
      const { app, createClient, execute, close, dispose, logger } =
        buildHarness({ dryRun });

      await expect(app.runOnce()).resolves.toBe('succeeded');

      expect(createClient).toHaveBeenCalledWith(
        databaseBackupConfig().mongoUri
      );
      expect(execute).toHaveBeenCalledWith(expect.objectContaining({ dryRun }));
      expect(logger.info).toHaveBeenCalledWith('Database backup started', {
        dryRun,
        host: 'db.example:27017',
        database: 'agro'
      });
      expect(logger.error).not.toHaveBeenCalled();
      expect(close).toHaveBeenCalledTimes(1);
      expect(dispose).toHaveBeenCalledTimes(1);
      expect(jest.getTimerCount()).toBe(0);
    }
  );

  it('names the stage, the cause and the duration of a copy that failed', async () => {
    const { app, execute, close, logger } = buildHarness();
    execute.mockImplementation(async () => {
      await jest.advanceTimersByTimeAsync(2_340);
      throw new CopyRunFailedException(
        'store',
        new CopyNotStoredException('cut')
      );
    });

    await expect(app.runOnce()).resolves.toBe('failed');

    expect(logger.error).toHaveBeenCalledWith(
      'Database backup failed',
      expect.objectContaining({
        message: expect.stringMatching(/^CopyNotStoredException.*cut/) as string
      }),
      { stage: 'store', durationSeconds: 2.3 }
    );
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('never logs the user or the password of a failed connection', async () => {
    const { app, connect, logger } = buildHarness();
    connect.mockRejectedValue(
      mongoServerError(
        18,
        'Authentication failed for backup-user with p@ss-word (p%40ss-word)'
      )
    );

    await expect(app.runOnce()).resolves.toBe('failed');

    expect(logger.error).toHaveBeenCalledWith(
      'Database backup failed',
      expect.objectContaining({
        message: expect.stringContaining(
          'MongoServerError (18): Authentication failed'
        ) as string
      }),
      expect.objectContaining({ stage: 'connect' })
    );
    expect(everythingLogged(logger)).not.toMatch(
      /backup-user|p@ss-word|p%40ss-word/
    );
  });

  const stops: [
    string,
    (app: DatabaseBackupApp) => Promise<unknown>,
    RegExp
  ][] = [
    [
      'the limit of its duration',
      () => jest.advanceTimersByTimeAsync(LIMIT_MS),
      /limit of 60000 ms/
    ],
    [
      'SIGTERM',
      (app) => {
        app.interrupt('SIGTERM');
        return Promise.resolve();
      },
      /SIGTERM/
    ]
  ];

  describe.each(stops)('stopped by %s', (_case, stop, reason) => {
    const flushed = (): Promise<unknown> => jest.advanceTimersByTimeAsync(0);

    it('fails when the connection never ends, and closes it', async () => {
      const { app, connect, close, execute, logger } = buildHarness();
      connect.mockImplementation(never);
      const run = app.runOnce();
      await flushed();

      await stop(app);

      await expect(run).resolves.toBe('failed');
      expect(logger.error).toHaveBeenCalledWith(
        'Database backup failed',
        expect.objectContaining({
          message: expect.stringMatching(reason) as string
        }),
        expect.objectContaining({ stage: 'connect' })
      );
      expect(execute).not.toHaveBeenCalled();
      expect(close).toHaveBeenCalledTimes(1);
    });

    it.each(['read', 'store'] as const)(
      'fails when the %s never ends',
      async (stage) => {
        const { app, hangAt, logger } = buildHarness();
        hangAt(stage);
        const run = app.runOnce();
        await flushed();

        await stop(app);

        await expect(run).resolves.toBe('failed');
        expect(logger.error).toHaveBeenCalledWith(
          'Database backup failed',
          expect.objectContaining({
            message: expect.stringMatching(reason) as string
          }),
          expect.objectContaining({ stage })
        );
      }
    );

    it('succeeds when the copy was already stored', async () => {
      const { app, close } = buildHarness();
      close.mockImplementation(never);
      const run = app.runOnce();
      await flushed();

      await stop(app);
      await jest.advanceTimersByTimeAsync(CLOSE_LIMIT_MS);

      await expect(run).resolves.toBe('succeeded');
    });
  });

  it('ends 5 s after a close that never ends, and says it', async () => {
    const { app, close, logger } = buildHarness();
    close.mockImplementation(never);
    let outcome: string | undefined;
    const run = app.runOnce().then((result) => {
      outcome = result;
    });

    await jest.advanceTimersByTimeAsync(CLOSE_LIMIT_MS - 1);
    expect(outcome).toBeUndefined();
    await jest.advanceTimersByTimeAsync(1);
    await run;

    expect(outcome).toBe('succeeded');
    expect(logger.warn).toHaveBeenCalledWith(
      'Database backup could not close its connections',
      expect.any(Error)
    );
  });

  it('succeeds when the close fails after a stored copy, without logging a credential', async () => {
    const { app, close, logger } = buildHarness();
    close.mockRejectedValue(new TypeError('backup-user is gone'));

    await expect(app.runOnce()).resolves.toBe('succeeded');

    expect(everythingLogged(logger)).not.toContain('backup-user');
  });
});
