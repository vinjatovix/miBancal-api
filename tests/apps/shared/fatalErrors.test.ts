import { EventEmitter } from 'node:events';

import type { MockInstance } from 'vitest';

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
  const flush = vi.fn(() => {
    steps.push('flushed');
    return Promise.resolve();
  });
  const exit = vi.fn((code: number) => {
    steps.push(`exited ${code}`);
  });
  const exitOnFatalError = createFatalErrorExit({ logger, flush, exit });

  return { exitOnFatalError, logger, flush, exit, steps };
};

describe('fatal errors', () => {
  let consoleError: MockInstance;

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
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

  it('writes nothing to the console when the logger works', async () => {
    const { exitOnFatalError } = buildExit();

    await exitOnFatalError('Error starting the worker', new Error('boom'));

    expect(consoleError).not.toHaveBeenCalled();
  });

  describe('when the logger itself fails', () => {
    const failingLogger = () => {
      const built = buildExit();
      built.logger.error.mockImplementation(() => {
        throw new Error('logger down');
      });
      return built;
    };

    it('writes one masked JSON line to the console instead', async () => {
      const { exitOnFatalError } = failingLogger();

      await exitOnFatalError(
        'Error starting the worker',
        new Error(`no user ${seeded.email}`)
      );

      expect(consoleError).toHaveBeenCalledTimes(1);
      const [firstCall] = consoleError.mock.calls as unknown[][];
      const line = String(firstCall?.[0]);
      expect(JSON.parse(line) as unknown).toEqual({
        level: 'error',
        service: 'fatalErrors',
        timestamp: expect.any(String) as unknown,
        message: 'Error starting the worker',
        error: expect.stringContaining(`no user ${REDACTED}`) as unknown
      });
      expect(line).not.toContain(seeded.email);
    });

    it('still sends pending telemetry and exits once', async () => {
      const { exitOnFatalError, steps, flush, exit } = failingLogger();

      await exitOnFatalError('Error starting the worker', new Error('boom'));

      expect(steps).toEqual(['flushed', 'exited 1']);
      expect(flush).toHaveBeenCalledTimes(1);
      expect(exit).toHaveBeenCalledTimes(1);
    });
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
