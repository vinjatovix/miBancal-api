import winston from 'winston';

import type { AppLogger } from '../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { REDACTED } from '../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import {
  LOCAL_CONSOLE_TEXT,
  RAW_ERROR
} from '../../../../src/Contexts/shared/plugins/telemetryFields.js';
import {
  buildWinstonEntry,
  type WinstonEntry
} from './__fixtures__/winstonEntries.js';
import { seeded } from './masking/__fixtures__/seededValues.js';

type TransportOptions = { silent?: boolean; format?: unknown };

type LoadedLogger = {
  winston: FakeWinston;
  otlpTransport: jest.Mock;
};

type FakeLoggerInstance = {
  add: jest.Mock;
  debug: jest.Mock;
  info: jest.Mock;
  warn: jest.Mock;
  error: jest.Mock;
  transports: unknown[];
};

type FakeWinston = {
  createLogger: jest.Mock<FakeLoggerInstance, [{ transports: unknown[] }]>;
  format: jest.Mock & {
    combine: jest.Mock;
    timestamp: jest.Mock;
    json: jest.Mock;
    colorize: jest.Mock;
    printf: jest.Mock;
  };
  transports: { Console: jest.Mock };
};

type Environment = { NODE_ENV: string; TEST_LOGS: boolean };

type LoadOptions = { logExportEnabled?: boolean };

const ENVS_MODULE = '../../../../src/Contexts/shared/plugins/loggerEnv.js';
const LOGGER_MODULE =
  '../../../../src/Contexts/shared/plugins/logger.plugin.js';
const TELEMETRY_MODULE =
  '../../../../src/Contexts/shared/infrastructure/telemetry/telemetryEnv.js';
const OTLP_TRANSPORT_MODULE = '@opentelemetry/winston-transport';

const OTLP_ENTRY_FORMAT = { name: 'otlp entry format' };
const JSON_FORMAT = { name: 'json format' };
const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const ANSI_ESCAPE = `${String.fromCodePoint(27)}[`;
const MESSAGE = Symbol.for('message');

const createFakeWinston = (): FakeWinston => {
  const loggerInstance: FakeLoggerInstance = {
    add: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    transports: []
  };

  return {
    createLogger: jest.fn<FakeLoggerInstance, [{ transports: unknown[] }]>(
      () => loggerInstance
    ),
    format: Object.assign(
      jest.fn(() => () => OTLP_ENTRY_FORMAT),
      {
        combine: jest.fn(),
        timestamp: jest.fn(),
        json: jest.fn(() => JSON_FORMAT),
        colorize: jest.fn(),
        printf: jest.fn()
      }
    ),
    transports: { Console: jest.fn() }
  };
};

const loadLogger = (
  environment: Environment,
  { logExportEnabled = false }: LoadOptions = {}
): LoadedLogger => {
  const winston = createFakeWinston();
  const otlpTransport = jest.fn();

  jest.isolateModules(() => {
    jest.doMock('winston', () => ({ __esModule: true, default: winston }));
    jest.doMock(OTLP_TRANSPORT_MODULE, () => ({
      OpenTelemetryTransportV3: otlpTransport
    }));
    jest.doMock(TELEMETRY_MODULE, () => ({
      isLogExportEnabled: () => logExportEnabled
    }));
    jest.doMock(ENVS_MODULE, () => ({ getLoggerEnv: () => environment }));
    jest
      .requireActual<{ buildLogger: (s: string) => AppLogger }>(LOGGER_MODULE)
      .buildLogger('test')
      .info('trigger');
  });

  return { winston, otlpTransport };
};

const loadLoggerWith = (environment: Environment): FakeWinston =>
  loadLogger(environment).winston;

const consoleOptions = (winston: FakeWinston): TransportOptions[] =>
  winston.transports.Console.mock.calls.map(
    ([options]: [TransportOptions]) => options
  );

const rootTransports = ({ winston, otlpTransport }: LoadedLogger): string[] =>
  (winston.createLogger.mock.calls[0]?.[0].transports ?? []).map(
    (transport) => {
      if (transport instanceof winston.transports.Console) return 'console';
      if (transport instanceof otlpTransport) return 'otlp';
      return 'other';
    }
  );

const serializedKeys = (entry: WinstonEntry): string[] => {
  const jsonFormat = winston.format.json();
  const formatted = jsonFormat.transform({ ...entry }, jsonFormat.options);
  const serialized =
    typeof formatted === 'object' ? formatted[MESSAGE] : undefined;
  if (typeof serialized !== 'string') {
    throw new TypeError('The JSON format produced no message');
  }
  return Object.keys(JSON.parse(serialized) as Record<string, unknown>).sort(
    (a, b) => a.localeCompare(b)
  );
};

const symbolKeysOfFirstCall = (method: jest.Mock): symbol[] => {
  const [entry] = method.mock.calls[0] as [object];
  return Object.getOwnPropertySymbols(entry);
};

type WrittenLines = { logger: AppLogger; lines: () => string[] };

const loadRealLogger = (environment: Environment): WrittenLines => {
  const lines: string[] = [];
  let logger: AppLogger | undefined;

  jest.isolateModules(() => {
    jest.doMock(TELEMETRY_MODULE, () => ({ isLogExportEnabled: () => false }));
    jest.doMock(ENVS_MODULE, () => ({ getLoggerEnv: () => environment }));
    const realWinston = jest.requireActual<typeof winston>('winston');
    // The fake winston other tests register with doMock outlives their isolation.
    jest.doMock('winston', () => ({ __esModule: true, default: realWinston }));
    const createLogger = jest.spyOn(realWinston, 'createLogger');
    logger = jest
      .requireActual<{ buildLogger: (s: string) => AppLogger }>(LOGGER_MODULE)
      .buildLogger('consoleShape');
    logger.debug('Creates the root logger');
    const root = createLogger.mock.results[0]?.value as winston.Logger;
    for (const transport of root.transports) {
      jest
        .spyOn(transport, 'log')
        .mockImplementation(
          (info: Record<symbol, unknown>, done: () => void) => {
            lines.push(String(info[MESSAGE]));
            done();
          }
        );
    }
  });

  if (logger === undefined) throw new TypeError('The logger did not load');
  return { logger, lines: () => [...lines] };
};

const buildTestLogger = (): {
  logger: AppLogger;
  rootLogger: FakeLoggerInstance;
} => {
  const fakeWinston = createFakeWinston();
  let logger: AppLogger | undefined;

  jest.isolateModules(() => {
    jest.doMock('winston', () => ({ __esModule: true, default: fakeWinston }));
    jest.doMock(ENVS_MODULE, () => ({
      getLoggerEnv: () => ({ NODE_ENV: 'test', TEST_LOGS: false })
    }));
    const { buildLogger } = jest.requireActual<{
      buildLogger: (s: string) => AppLogger;
    }>(LOGGER_MODULE);
    logger = buildLogger('myService');
  });

  if (logger === undefined) throw new TypeError('The logger did not load');
  logger.info('trigger');
  const rootLogger = fakeWinston.createLogger.mock.results[0]
    ?.value as FakeLoggerInstance;
  rootLogger.info.mockClear();
  return { logger, rootLogger };
};

describe('logger plugin transports', () => {
  afterEach(() => {
    jest.resetModules();
    jest.restoreAllMocks();
  });

  describe.each(['production', 'development', 'test'])(
    'under %s',
    (nodeEnv) => {
      it('should write only to the console when the export is off', () => {
        const loaded = loadLogger({ NODE_ENV: nodeEnv, TEST_LOGS: false });

        expect(rootTransports(loaded)).toEqual(['console']);
      });
    }
  );

  describe.each(['production', 'development'])('under %s', (nodeEnv) => {
    it('should write only to the console and the OTLP export when the export is on', () => {
      const loaded = loadLogger(
        { NODE_ENV: nodeEnv, TEST_LOGS: false },
        { logExportEnabled: true }
      );

      expect(rootTransports(loaded)).toEqual(['console', 'otlp']);
    });
  });

  describe('under test', () => {
    it('should keep the console silent by default', () => {
      const winston = loadLoggerWith({ NODE_ENV: 'test', TEST_LOGS: false });

      expect(consoleOptions(winston)).toEqual([
        expect.objectContaining({ silent: true })
      ]);
    });

    it('should print to the console when test logs are enabled', () => {
      const winston = loadLoggerWith({ NODE_ENV: 'test', TEST_LOGS: true });

      expect(consoleOptions(winston)).toEqual([
        expect.objectContaining({ silent: false })
      ]);
    });
  });

  describe('under development', () => {
    it('should print colored lines to the console', () => {
      const winston = loadLoggerWith({
        NODE_ENV: 'development',
        TEST_LOGS: false
      });

      expect(consoleOptions(winston)).toEqual([
        expect.objectContaining({ silent: false })
      ]);
      expect(winston.format.colorize).toHaveBeenCalledWith({ all: true });
    });

    it('should write the colored line format unchanged', () => {
      const { logger, lines } = loadRealLogger({
        NODE_ENV: 'development',
        TEST_LOGS: false
      });

      logger.info('Bed created', { bedId: 'bed-1' });

      expect(lines()).toHaveLength(1);
      expect(lines()[0]).toContain(ANSI_ESCAPE);
      expect(lines()[0]).toContain('consoleShape');
      expect(lines()[0]).toContain('bedId=bed-1');
    });
  });

  describe('under production', () => {
    it('should write every level of the console as JSON to standard output', () => {
      const winston = loadLoggerWith({
        NODE_ENV: 'production',
        TEST_LOGS: false
      });

      expect(consoleOptions(winston)).toEqual([{ format: JSON_FORMAT }]);
    });

    it('should write each entry as one line that parses as one JSON object', () => {
      const { logger, lines } = loadRealLogger({
        NODE_ENV: 'production',
        TEST_LOGS: false
      });

      logger.warn(
        'MongoDB connection failed, retrying',
        new TypeError('down'),
        {
          attempt: 1
        }
      );

      expect(lines()).toHaveLength(1);
      expect(lines()[0]).not.toContain('\n');
      expect(JSON.parse(lines()[0] ?? '')).toEqual({
        level: 'warn',
        service: 'consoleShape',
        timestamp: expect.stringMatching(ISO_8601) as unknown,
        message: 'MongoDB connection failed, retrying',
        error: expect.stringContaining('TypeError: down') as unknown,
        attempt: 1
      });
    });

    it('should mask a sensitive field in the console line', () => {
      const { logger, lines } = loadRealLogger({
        NODE_ENV: 'production',
        TEST_LOGS: false
      });

      logger.info('Login refused', {
        password: seeded.secret,
        detail: seeded.email
      });

      expect(JSON.parse(lines()[0] ?? '')).toMatchObject({
        password: REDACTED,
        detail: REDACTED
      });
      expect(lines().join('')).not.toContain(seeded.secret);
      expect(lines().join('')).not.toContain(seeded.email);
    });

    it('should write no export-only or local-only value in the console line', () => {
      const { logger, lines } = loadRealLogger({
        NODE_ENV: 'production',
        TEST_LOGS: false
      });
      const rawError = new TypeError('raw only for the export');

      logger.error('Request failed', rawError, { requestId: 'req-1' });

      const keys = Object.keys(JSON.parse(lines()[0] ?? '') as object);
      expect(keys.toSorted((a, b) => a.localeCompare(b))).toEqual([
        'error',
        'level',
        'message',
        'requestId',
        'service',
        'timestamp'
      ]);
      expect(lines()[0]).not.toContain(ANSI_ESCAPE);
    });
  });

  describe('buildLogger metadata propagation', () => {
    it('forwards message and metadata to winston on debug and info', () => {
      const { logger, rootLogger } = buildTestLogger();

      logger.debug('debug msg', { extra: 'debugValue' });

      expect(rootLogger.debug).toHaveBeenCalledWith({
        service: 'myService',
        message: 'debug msg',
        extra: 'debugValue'
      });

      logger.info('info msg', { count: 42 });
      expect(rootLogger.info).toHaveBeenCalledWith({
        service: 'myService',
        message: 'info msg',
        count: 42
      });
    });

    it('forwards message, error stack, and metadata to winston on warn and error', () => {
      const { logger, rootLogger } = buildTestLogger();
      const testError = new Error('boom');

      logger.warn('warn msg', testError, { attempt: 3 });

      expect(rootLogger.warn).toHaveBeenCalledWith({
        service: 'myService',
        message: 'warn msg',
        error: testError.stack,
        [RAW_ERROR]: testError,
        attempt: 3
      });

      logger.error('error msg', testError, { critical: true });
      expect(rootLogger.error).toHaveBeenCalledWith({
        service: 'myService',
        message: 'error msg',
        error: testError.stack,
        [RAW_ERROR]: testError,
        critical: true
      });
    });

    it('keeps a non-Error value as is next to the raw value for the export', () => {
      const { logger, rootLogger } = buildTestLogger();

      logger.error('error msg', 'broker unavailable');

      expect(rootLogger.error).toHaveBeenCalledWith({
        service: 'myService',
        message: 'error msg',
        error: 'broker unavailable',
        [RAW_ERROR]: 'broker unavailable'
      });
    });

    it('adds no raw error to debug and info entries', () => {
      const { logger, rootLogger } = buildTestLogger();

      logger.debug('debug msg');
      logger.info('info msg');

      expect(symbolKeysOfFirstCall(rootLogger.debug)).not.toContain(RAW_ERROR);
      expect(symbolKeysOfFirstCall(rootLogger.info)).not.toContain(RAW_ERROR);
    });
  });

  describe('OTLP export', () => {
    it.each(['development', 'production'])(
      'should add the OTLP transport with the OTLP entry format under %s when the export is on',
      (nodeEnv) => {
        const { otlpTransport } = loadLogger(
          { NODE_ENV: nodeEnv, TEST_LOGS: false },
          { logExportEnabled: true }
        );

        expect(otlpTransport).toHaveBeenCalledTimes(1);
        expect(otlpTransport).toHaveBeenCalledWith({
          format: OTLP_ENTRY_FORMAT
        });
      }
    );

    it.each(['development', 'production'])(
      'should not add the OTLP transport under %s when the export is off',
      (nodeEnv) => {
        const { otlpTransport } = loadLogger({
          NODE_ENV: nodeEnv,
          TEST_LOGS: false
        });

        expect(otlpTransport).not.toHaveBeenCalled();
      }
    );

    it('should never add the OTLP transport under test', () => {
      const { otlpTransport } = loadLogger(
        { NODE_ENV: 'test', TEST_LOGS: false },
        { logExportEnabled: true }
      );

      expect(otlpTransport).not.toHaveBeenCalled();
    });

    it('should keep the console JSON unchanged by the export-only and local-only fields', () => {
      const plain = buildWinstonEntry({ level: 'error', meta: { attempt: 1 } });
      const withExportFields = {
        ...buildWinstonEntry({
          level: 'error',
          meta: { attempt: 1 },
          rawError: new Error('boom')
        }),
        [LOCAL_CONSOLE_TEXT]: 'console only'
      };

      expect(Object.getOwnPropertySymbols(withExportFields)).toEqual(
        expect.arrayContaining([RAW_ERROR, LOCAL_CONSOLE_TEXT])
      );
      expect(serializedKeys(withExportFields)).toEqual(serializedKeys(plain));
    });
  });
});
