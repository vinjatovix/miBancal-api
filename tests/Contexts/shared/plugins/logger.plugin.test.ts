import winston from 'winston';

import type { AppLogger } from '../../../../src/Contexts/shared/plugins/logger.plugin.js';
import {
  LOCAL_CONSOLE_TEXT,
  RAW_ERROR
} from '../../../../src/Contexts/shared/plugins/telemetryFields.js';
import {
  buildWinstonEntry,
  type WinstonEntry
} from './__fixtures__/winstonEntries.js';

type TransportOptions = {
  silent?: boolean;
  filename?: string;
  level?: string;
  maxFiles?: string;
  utc?: boolean;
  expireAfterSeconds?: number;
  collection?: string;
};

type LoadedLogger = {
  winston: FakeWinston;
  dailyRotateFile: jest.Mock;
  otlpTransport: jest.Mock;
  attachMongoTransport: (client: unknown) => void;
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
  createLogger: jest.Mock<FakeLoggerInstance>;
  format: jest.Mock & {
    combine: jest.Mock;
    timestamp: jest.Mock;
    json: jest.Mock;
    colorize: jest.Mock;
    printf: jest.Mock;
  };
  transports: { File: jest.Mock; Console: jest.Mock; MongoDB: jest.Mock };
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
    createLogger: jest.fn(() => loggerInstance),
    format: Object.assign(
      jest.fn(() => () => OTLP_ENTRY_FORMAT),
      {
        combine: jest.fn(),
        timestamp: jest.fn(),
        json: jest.fn(),
        colorize: jest.fn(),
        printf: jest.fn()
      }
    ),
    transports: { File: jest.fn(), Console: jest.fn(), MongoDB: jest.fn() }
  };
};

const loadLogger = (
  environment: Environment,
  { logExportEnabled = false }: LoadOptions = {}
): LoadedLogger => {
  const winston = createFakeWinston();
  const dailyRotateFile = jest.fn();
  const otlpTransport = jest.fn();
  let loaded:
    | Omit<LoadedLogger, 'winston' | 'dailyRotateFile' | 'otlpTransport'>
    | undefined;

  jest.isolateModules(() => {
    jest.doMock('winston', () => ({ __esModule: true, default: winston }));
    jest.doMock('winston-mongodb', () => ({}));
    jest.doMock('winston-daily-rotate-file', () => ({
      __esModule: true,
      default: dailyRotateFile
    }));
    jest.doMock(OTLP_TRANSPORT_MODULE, () => ({
      OpenTelemetryTransportV3: otlpTransport
    }));
    jest.doMock(TELEMETRY_MODULE, () => ({
      isLogExportEnabled: () => logExportEnabled
    }));
    jest.doMock(ENVS_MODULE, () => ({ getLoggerEnv: () => environment }));
    const module = jest.requireActual<{
      buildLogger: (s: string) => AppLogger;
      attachMongoTransport: (client: unknown) => void;
    }>(LOGGER_MODULE);
    module.buildLogger('test').info('trigger');
    loaded = { attachMongoTransport: module.attachMongoTransport };
  });

  if (loaded === undefined) throw new TypeError('The logger did not load');
  return { winston, dailyRotateFile, otlpTransport, ...loaded };
};

const loadLoggerWith = (environment: Environment): FakeWinston =>
  loadLogger(environment).winston;

const rotatedFileOptions = (dailyRotateFile: jest.Mock): TransportOptions[] =>
  dailyRotateFile.mock.calls.map(([options]: [TransportOptions]) => options);

const NINETY_DAYS_IN_SECONDS = 90 * 24 * 60 * 60;

const consoleOptions = (winston: FakeWinston): TransportOptions[] =>
  winston.transports.Console.mock.calls.map(
    ([options]: [TransportOptions]) => options
  );

const MESSAGE = Symbol.for('message');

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

const buildTestLogger = (): {
  logger: AppLogger;
  rootLogger: FakeLoggerInstance;
} => {
  const fakeWinston = createFakeWinston();
  let logger: AppLogger | undefined;

  jest.isolateModules(() => {
    jest.doMock('winston', () => ({ __esModule: true, default: fakeWinston }));
    jest.doMock('winston-mongodb', () => ({}));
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
  });

  describe('under test', () => {
    it('should build no file transport', () => {
      const winston = loadLoggerWith({ NODE_ENV: 'test', TEST_LOGS: false });

      expect(winston.transports.File).not.toHaveBeenCalled();
    });

    it('should build no rotated file transport', () => {
      const { dailyRotateFile } = loadLogger({
        NODE_ENV: 'test',
        TEST_LOGS: false
      });

      expect(dailyRotateFile).not.toHaveBeenCalled();
    });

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
      expect(winston.transports.File).not.toHaveBeenCalled();
    });
  });

  describe('under development', () => {
    it('should build both rotated file transports and a printing console', () => {
      const { winston, dailyRotateFile } = loadLogger({
        NODE_ENV: 'development',
        TEST_LOGS: false
      });

      expect(dailyRotateFile).toHaveBeenCalledTimes(2);
      expect(winston.transports.File).not.toHaveBeenCalled();
      expect(consoleOptions(winston)).toEqual([
        expect.objectContaining({ silent: false })
      ]);
    });
  });

  describe('under production', () => {
    it('should build both rotated file transports and no console', () => {
      const { winston, dailyRotateFile } = loadLogger({
        NODE_ENV: 'production',
        TEST_LOGS: false
      });

      expect(dailyRotateFile).toHaveBeenCalledTimes(2);
      expect(winston.transports.Console).not.toHaveBeenCalled();
    });

    it('should write one file per UTC day for info and for errors, kept 89 days', () => {
      const { dailyRotateFile } = loadLogger({
        NODE_ENV: 'production',
        TEST_LOGS: false
      });

      expect(rotatedFileOptions(dailyRotateFile)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            filename: 'logs/info-%DATE%.log',
            maxFiles: '89d',
            utc: true
          }),
          expect.objectContaining({
            filename: 'logs/error-%DATE%.log',
            level: 'error',
            maxFiles: '89d',
            utc: true
          })
        ])
      );
    });
  });

  describe('log retention', () => {
    it('should let the database expire stored logs after the same 90 days', () => {
      const { winston, attachMongoTransport } = loadLogger({
        NODE_ENV: 'production',
        TEST_LOGS: false
      });

      attachMongoTransport({});

      expect(winston.transports.MongoDB).toHaveBeenCalledWith(
        expect.objectContaining({
          collection: 'logs',
          expireAfterSeconds: NINETY_DAYS_IN_SECONDS
        })
      );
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

    it('should keep the JSON written to files unchanged by the export-only fields', () => {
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
