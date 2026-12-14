import { EventEmitter } from 'node:events';
import { inspect } from 'node:util';

import {
  createFatalErrorExit,
  installCrashGuards
} from '../../../src/apps/shared/index.js';
import { REDACTED } from '../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import { fakeLogger } from '../../Contexts/shared/infrastructure/mailer/fakeLogger.js';
import { seeded } from '../../Contexts/shared/plugins/masking/__fixtures__/seededValues.js';

const buildExit = () => {
  const steps: string[] = [];
  const logger = fakeLogger();
  logger.error.mockImplementation(() => steps.push('logged'));
  const flush = jest.fn(() => {
    steps.push('flushed');
    return Promise.resolve();
  });
  const exit = jest.fn((code: number) => {
    steps.push(`exited ${code}`);
  });
  const exitOnFatalError = createFatalErrorExit({ logger, flush, exit });

  return { exitOnFatalError, logger, flush, exit, steps };
};

describe('fatal errors', () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it('logs the error, sends pending telemetry and then exits with failure', async () => {
    const { exitOnFatalError, logger, steps } = buildExit();
    const failure = new Error('boom');

    await exitOnFatalError('Error starting the worker', failure);

    expect(logger.error).toHaveBeenCalledWith(
      'Error starting the worker',
      failure
    );
    expect(steps).toEqual(['logged', 'flushed', 'exited 1']);
  });

  it('still writes the error to standard error', async () => {
    const { exitOnFatalError } = buildExit();
    const failure = new Error('boom');

    await exitOnFatalError('Error starting the worker', failure);

    expect(consoleError).toHaveBeenCalledWith(
      'Error starting the worker:',
      failure
    );
  });

  it('masks personal data on standard error', async () => {
    const { exitOnFatalError } = buildExit();

    await exitOnFatalError('boom', new Error(`no user ${seeded.email}`));

    expect(consoleError).toHaveBeenCalledWith(
      'boom:',
      expect.objectContaining({ message: `no user ${REDACTED}` })
    );
    expect(inspect(consoleError.mock.calls)).not.toContain(seeded.email);
  });

  it('still exits when the error cannot be masked', async () => {
    const { exitOnFatalError, steps } = buildExit();

    await exitOnFatalError('boom', {
      toJSON: () => {
        throw new TypeError('unreadable');
      }
    });

    expect(steps).toContain('exited 1');
  });

  it('still sends pending telemetry and exits when the logger itself fails', async () => {
    const { exitOnFatalError, logger, steps } = buildExit();
    logger.error.mockImplementation(() => {
      throw new Error('logger down');
    });

    await exitOnFatalError('Error starting the worker', new Error('boom'));

    expect(steps).toEqual(['flushed', 'exited 1']);
  });

  it('handles only the first fatal error when another arrives while exiting', async () => {
    const { exitOnFatalError, logger, exit } = buildExit();

    await Promise.all([
      exitOnFatalError('first', new Error('one')),
      exitOnFatalError('second', new Error('two'))
    ]);

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  describe('crash guards', () => {
    it('log an uncaught exception before exiting', async () => {
      const { exitOnFatalError, logger, flush, exit } = buildExit();
      const events = new EventEmitter();
      installCrashGuards(exitOnFatalError, events);
      const failure = new Error('uncaught');

      events.emit('uncaughtException', failure);
      await flush.mock.results[0]?.value;

      expect(logger.error).toHaveBeenCalledWith('Uncaught exception', failure);
      expect(exit).toHaveBeenCalledWith(1);
    });

    it('log an unhandled rejection whatever its reason before exiting', async () => {
      const { exitOnFatalError, logger, flush, exit } = buildExit();
      const events = new EventEmitter();
      installCrashGuards(exitOnFatalError, events);

      events.emit('unhandledRejection', 'not an error');
      await flush.mock.results[0]?.value;

      expect(logger.error).toHaveBeenCalledWith(
        'Unhandled promise rejection',
        'not an error'
      );
      expect(exit).toHaveBeenCalledWith(1);
    });
  });
});
