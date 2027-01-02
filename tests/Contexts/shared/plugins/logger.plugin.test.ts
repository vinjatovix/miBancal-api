import type { Mock } from 'vitest';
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
  otlpTransport: Mock;
};

type FakeLoggerInstance = {
  add: Mock;
  debug: Mock;
  info: Mock;
  warn: Mock;
  error: Mock;
  transports: unknown[];
};

type FakeWinston = {
  createLogger: Mock<
    (...args: [{ transports: unknown[] }]) => FakeLoggerInstance
  >;
  format: Mock & {
    combine: Mock;
    timestamp: Mock;
    json: Mock;
    colorize: Mock;
    printf: Mock;
  };
  transports: { Console: Mock<(options: TransportOptions) => void> };
};

type Environment = { NODE_ENV: string; TEST_LOGS: boolean };

type LoggerModule = { buildLogger: (service: string) => AppLogger };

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
    add: vi.fn(),
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    transports: []
  };

  return {
    createLogger: vi.fn<
      (...args: [{ transports: unknown[] }]) => FakeLoggerInstance
    >(() => loggerInstance),
    format: Object.assign(
      vi.fn(() => () => OTLP_ENTRY_FORMAT),
      {
        combine: vi.fn(),
        timestamp: vi.fn(),
        json: vi.fn(() => JSON_FORMAT),
        colorize: vi.fn(),
        printf: vi.fn()
      }
    ),
    transports: { Console: vi.fn() }
  };
};

const importLogger = async (): Promise<LoggerModule> =>
  (await import(LOGGER_MODULE)) as LoggerModule;

const loadLogger = async (
  environment: Environment,
  { logExportEnabled = false }: LoadOptions = {}
): Promise<LoadedLogger> => {
  const winston = createFakeWinston();
  const otlpTransport = vi.fn();

  vi.resetModules();
  vi.doMock('winston', () => ({ default: winston }));
  vi.doMock(OTLP_TRANSPORT_MODULE, () => ({
    OpenTelemetryTransportV3: otlpTransport
  }));
  vi.doMock(TELEMETRY_MODULE, () => ({
    isLogExportEnabled: () => logExportEnabled
  }));
  vi.doMock(ENVS_MODULE, () => ({ getLoggerEnv: () => environment }));
  const { buildLogger } = await importLogger();
  buildLogger('test').info('trigger');

  return { winston, otlpTransport };
};

const loadLoggerWith = async (environment: Environment): Promise<FakeWinston> =>
  (await loadLogger(environment)).winston;

const consoleOptions = (winston: FakeWinston): TransportOptions[] =>
  winston.transports.Console.mock.calls.map(([options]) => options);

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

const symbolKeysOfFirstCall = (method: Mock): symbol[] => {
  const [entry] = method.mock.calls[0] as [object];
  return Object.getOwnPropertySymbols(entry);
};

type WrittenLines = { logger: AppLogger; lines: () => string[] };

const loadRealLogger = async (
  environment: Environment
): Promise<WrittenLines> => {
  const lines: string[] = [];

  vi.resetModules();
  vi.doUnmock('winston');
  vi.doMock(TELEMETRY_MODULE, () => ({ isLogExportEnabled: () => false }));
  vi.doMock(ENVS_MODULE, () => ({ getLoggerEnv: () => environment }));
  const createLogger = vi.spyOn(winston, 'createLogger');
  const { buildLogger } = await importLogger();
  const logger = buildLogger('consoleShape');
  logger.debug('Creates the root logger');
  const root = createLogger.mock.results[0]?.value as winston.Logger;
  for (const transport of root.transports) {
    vi.spyOn(transport, 'log').mockImplementation(
      (info: Record<symbol, unknown>, done: () => void) => {
        lines.push(String(info[MESSAGE]));
        done();
      }
    );
  }

  return { logger, lines: () => [...lines] };
};

const buildTestLogger = async (): Promise<{
  logger: AppLogger;
  rootLogger: FakeLoggerInstance;
}> => {
  const fakeWinston = createFakeWinston();

  vi.resetModules();
  vi.doMock('winston', () => ({ default: fakeWinston }));
  vi.doMock(ENVS_MODULE, () => ({
    getLoggerEnv: () => ({ NODE_ENV: 'test', TEST_LOGS: false })
  }));
  const { buildLogger } = await importLogger();
  const logger = buildLogger('myService');
  logger.info('trigger');
  const rootLogger = fakeWinston.createLogger.mock.results[0]
    ?.value as FakeLoggerInstance;
  rootLogger.info.mockClear();
  return { logger, rootLogger };
};

describe('logger plugin transports', () => {
  afterEach(() => {
    ['winston', OTLP_TRANSPORT_MODULE, TELEMETRY_MODULE, ENVS_MODULE].forEach(
      (module) => vi.doUnmock(module)
    );
    vi.resetModules();
    vi.restoreAllMocks();
  });

  describe.each(['production', 'development', 'test'])(
    'under %s',
    (nodeEnv) => {
      it('should write only to the console when the export is off', async () => {
        const loaded = await loadLogger({
          NODE_ENV: nodeEnv,
          TEST_LOGS: false
        });

        expect(rootTransports(loaded)).toEqual(['console']);
      });
    }
  );

  describe.each(['production', 'development'])('under %s', (nodeEnv) => {
    it('should write only to the console and the OTLP export when the export is on', async () => {
      const loaded = await loadLogger(
        { NODE_ENV: nodeEnv, TEST_LOGS: false },
        { logExportEnabled: true }
      );

      expect(rootTransports(loaded)).toEqual(['console', 'otlp']);
    });
  });

  describe('under test', () => {
    it('should keep the console silent by default', async () => {
      const winston = await loadLoggerWith({
        NODE_ENV: 'test',
        TEST_LOGS: false
      });

      expect(consoleOptions(winston)).toEqual([
        expect.objectContaining({ silent: true })
      ]);
    });

    it('should print to the console when test logs are enabled', async () => {
      const winston = await loadLoggerWith({
        NODE_ENV: 'test',
        TEST_LOGS: true
      });

      expect(consoleOptions(winston)).toEqual([
        expect.objectContaining({ silent: false })
      ]);
    });
  });

  describe('under development', () => {
    it('should print colored lines to the console', async () => {
      const winston = await loadLoggerWith({
        NODE_ENV: 'development',
        TEST_LOGS: false
      });

      expect(consoleOptions(winston)).toEqual([
        expect.objectContaining({ silent: false })
      ]);
      expect(winston.format.colorize).toHaveBeenCalledWith({ all: true });
    });

    it('should write the colored line format unchanged', async () => {
      const { logger, lines } = await loadRealLogger({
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
    it('should write every level of the console as JSON to standard output', async () => {
      const winston = await loadLoggerWith({
        NODE_ENV: 'production',
        TEST_LOGS: false
      });

      expect(consoleOptions(winston)).toEqual([{ format: JSON_FORMAT }]);
    });

    it('should write each entry as one line that parses as one JSON object', async () => {
      const { logger, lines } = await loadRealLogger({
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

    it('should mask a sensitive field in the console line', async () => {
      const { logger, lines } = await loadRealLogger({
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

    it('should write no export-only or local-only value in the console line', async () => {
      const { logger, lines } = await loadRealLogger({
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
    it('forwards message and metadata to winston on debug and info', async () => {
      const { logger, rootLogger } = await buildTestLogger();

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

    it('forwards message, error stack, and metadata to winston on warn and error', async () => {
      const { logger, rootLogger } = await buildTestLogger();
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

    it('keeps a non-Error value as is next to the raw value for the export', async () => {
      const { logger, rootLogger } = await buildTestLogger();

      logger.error('error msg', 'broker unavailable');

      expect(rootLogger.error).toHaveBeenCalledWith({
        service: 'myService',
        message: 'error msg',
        error: 'broker unavailable',
        [RAW_ERROR]: 'broker unavailable'
      });
    });

    it('adds no raw error to debug and info entries', async () => {
      const { logger, rootLogger } = await buildTestLogger();

      logger.debug('debug msg');
      logger.info('info msg');

      expect(symbolKeysOfFirstCall(rootLogger.debug)).not.toContain(RAW_ERROR);
      expect(symbolKeysOfFirstCall(rootLogger.info)).not.toContain(RAW_ERROR);
    });
  });

  describe('OTLP export', () => {
    it.each(['development', 'production'])(
      'should add the OTLP transport with the OTLP entry format under %s when the export is on',
      async (nodeEnv) => {
        const { otlpTransport } = await loadLogger(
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
      async (nodeEnv) => {
        const { otlpTransport } = await loadLogger({
          NODE_ENV: nodeEnv,
          TEST_LOGS: false
        });

        expect(otlpTransport).not.toHaveBeenCalled();
      }
    );

    it('should never add the OTLP transport under test', async () => {
      const { otlpTransport } = await loadLogger(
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
