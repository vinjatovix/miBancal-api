import { logs } from '@opentelemetry/api';
import {
  InMemoryLogRecordExporter,
  LoggerProvider,
  type ReadableLogRecord,
  SimpleLogRecordProcessor
} from '@opentelemetry/sdk-logs';
import { OpenTelemetryTransportV3 } from '@opentelemetry/winston-transport';
import winston from 'winston';

import { otlpEntryFormat } from '../../../../src/Contexts/shared/plugins/otlpEntryFormat.js';
import {
  buildWinstonEntry,
  type WinstonEntry
} from './__fixtures__/winstonEntries.js';

const EXCEPTION_TYPE = 'exception.type';
const EXCEPTION_MESSAGE = 'exception.message';
const EXCEPTION_STACKTRACE = 'exception.stacktrace';
const HTTP_ROUTE = 'http.route';
const HTTP_STATUS_CODE = 'http.response.status_code';

describe('OTLP entry format', () => {
  let exporter: InMemoryLogRecordExporter;
  let provider: LoggerProvider;
  let transport: OpenTelemetryTransportV3;
  let logger: winston.Logger;

  beforeEach(() => {
    exporter = new InMemoryLogRecordExporter();
    provider = new LoggerProvider({
      processors: [new SimpleLogRecordProcessor({ exporter })]
    });
    logs.setGlobalLoggerProvider(provider);
    transport = new OpenTelemetryTransportV3({ format: otlpEntryFormat() });
    logger = winston.createLogger({
      level: 'debug',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
      ),
      transports: [transport]
    });
  });

  afterEach(async () => {
    logger.close();
    logs.disable();
    await provider.shutdown();
  });

  const emit = async (entry: WinstonEntry): Promise<ReadableLogRecord> => {
    const logged = new Promise<void>((resolve) => {
      transport.once('logged', () => {
        resolve();
      });
    });
    logger.log(entry);
    await logged;
    const [record] = exporter.getFinishedLogRecords();
    if (record === undefined) {
      throw new TypeError('No log record was exported');
    }
    return record;
  };

  describe('severity', () => {
    it.each([
      ['debug', 5],
      ['info', 9],
      ['warn', 13],
      ['error', 17]
    ])(
      'should map the %s level to severity number %i',
      async (level, severityNumber) => {
        const record = await emit(buildWinstonEntry({ level }));

        expect(record.severityNumber).toBe(severityNumber);
        expect(record.severityText).toBe(level);
      }
    );
  });

  describe('body and component', () => {
    it('should send the message as the body', async () => {
      const record = await emit(buildWinstonEntry({ message: 'Bed created' }));

      expect(record.body).toBe('Bed created');
    });

    it('should send the logger name as the component attribute', async () => {
      const record = await emit(buildWinstonEntry({ service: 'outboxWorker' }));

      expect(record.attributes.component).toBe('outboxWorker');
    });

    it('should fall back to a generic component when the entry has no logger name', async () => {
      const record = await emit(buildWinstonEntry({ service: undefined }));

      expect(record.attributes.component).toBe('app');
    });

    it('should not send the Winston service, timestamp or error fields', async () => {
      const failure = new Error('boom');
      const record = await emit(
        buildWinstonEntry({
          level: 'error',
          meta: { error: failure.stack },
          rawError: failure
        })
      );

      expect(record.attributes).not.toHaveProperty('service');
      expect(record.attributes).not.toHaveProperty('timestamp');
      expect(record.attributes).not.toHaveProperty('error');
    });
  });

  describe('exceptions', () => {
    it('should send an Error as exception type, message and stack trace', async () => {
      const failure = new RangeError('Out of range');
      const record = await emit(
        buildWinstonEntry({
          level: 'error',
          meta: { error: failure.stack },
          rawError: failure
        })
      );

      expect(record.attributes).toMatchObject({
        [EXCEPTION_TYPE]: 'RangeError',
        [EXCEPTION_MESSAGE]: 'Out of range',
        [EXCEPTION_STACKTRACE]: failure.stack
      });
    });

    it('should send a text error as the exception message only', async () => {
      const record = await emit(
        buildWinstonEntry({
          level: 'warn',
          meta: { error: 'broker unavailable' },
          rawError: 'broker unavailable'
        })
      );

      expect(record.attributes[EXCEPTION_MESSAGE]).toBe('broker unavailable');
      expect(record.attributes).not.toHaveProperty(EXCEPTION_TYPE);
      expect(record.attributes).not.toHaveProperty(EXCEPTION_STACKTRACE);
    });

    it('should send any other error value as its JSON in the exception message', async () => {
      const failure = { reason: 'timeout', attempts: 3 };
      const record = await emit(
        buildWinstonEntry({
          level: 'error',
          meta: { error: failure },
          rawError: failure
        })
      );

      expect(record.attributes[EXCEPTION_MESSAGE]).toBe(
        JSON.stringify(failure)
      );
    });

    it('should still export an error value that cannot be turned into JSON', async () => {
      const failure: Record<string, unknown> = { reason: 'timeout' };
      failure.cause = failure;

      const record = await emit(
        buildWinstonEntry({
          level: 'error',
          message: 'Weather fetch failed',
          meta: { error: failure },
          rawError: failure
        })
      );

      expect(record.body).toBe('Weather fetch failed');
      expect(record.attributes[EXCEPTION_MESSAGE]).toEqual(expect.any(String));
    });

    it('should drop an error field that comes without the original error', async () => {
      const record = await emit(
        buildWinstonEntry({ level: 'info', meta: { error: 'stale value' } })
      );

      expect(record.attributes).not.toHaveProperty('error');
      expect(Object.keys(record.attributes)).not.toEqual(
        expect.arrayContaining([expect.stringMatching(/^exception\./)])
      );
    });

    it('should send no exception for an entry without an error', async () => {
      const record = await emit(buildWinstonEntry({ level: 'info' }));

      expect(Object.keys(record.attributes)).not.toEqual(
        expect.arrayContaining([expect.stringMatching(/^exception\./)])
      );
    });

    it('should send no exception for a warning logged without an error', async () => {
      const record = await emit(
        buildWinstonEntry({
          level: 'warn',
          meta: { error: undefined },
          rawError: undefined
        })
      );

      expect(Object.keys(record.attributes)).not.toEqual(
        expect.arrayContaining([expect.stringMatching(/^exception\./)])
      );
    });
  });

  describe('metadata', () => {
    it('should send each meta key as an attribute with its own name', async () => {
      const record = await emit(
        buildWinstonEntry({ meta: { attempt: 3, critical: true } })
      );

      expect(record.attributes).toMatchObject({ attempt: 3, critical: true });
    });

    it('should send a nested plain object as a map', async () => {
      const record = await emit(
        buildWinstonEntry({ meta: { event: { name: 'BedCreated', v: 1 } } })
      );

      expect(record.attributes.event).toEqual({ name: 'BedCreated', v: 1 });
    });

    it('should send the telemetry attributes with their dotted names', async () => {
      const record = await emit(
        buildWinstonEntry({
          telemetryAttributes: {
            [HTTP_ROUTE]: '/api/v1/beds/:id',
            [HTTP_STATUS_CODE]: 200
          }
        })
      );

      expect(record.attributes).toMatchObject({
        [HTTP_ROUTE]: '/api/v1/beds/:id',
        [HTTP_STATUS_CODE]: 200
      });
    });
  });
});
