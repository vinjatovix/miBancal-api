import { logs, trace } from '@opentelemetry/api';
import {
  InMemoryLogRecordExporter,
  LoggerProvider,
  SimpleLogRecordProcessor
} from '@opentelemetry/sdk-logs';
import { OpenTelemetryTransportV3 } from '@opentelemetry/winston-transport';
import winston from 'winston';

import { buildLogger } from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { otlpEntryFormat } from '../../../../../src/Contexts/shared/plugins/otlpEntryFormat.js';
import {
  startTestTracing,
  type TestTracing
} from './__fixtures__/testTracing.js';

describe('log and trace correlation', () => {
  let tracing: TestTracing;
  let exporter: InMemoryLogRecordExporter;
  let provider: LoggerProvider;
  let otlpTransport: OpenTelemetryTransportV3;
  let fileLikeEntries: unknown[];
  let logger: winston.Logger;

  beforeEach(() => {
    tracing = startTestTracing();
    exporter = new InMemoryLogRecordExporter();
    provider = new LoggerProvider({
      processors: [new SimpleLogRecordProcessor({ exporter })]
    });
    logs.setGlobalLoggerProvider(provider);
    otlpTransport = new OpenTelemetryTransportV3({ format: otlpEntryFormat() });
    fileLikeEntries = [];
    const capture = new winston.transports.Console({
      log: (entry: unknown, next: () => void) => {
        fileLikeEntries.push(entry);
        next();
      }
    });
    logger = rootLoggerOfTheApplication();
    logger.add(otlpTransport).add(capture);
  });

  const rootLoggerOfTheApplication = (): winston.Logger => {
    const createLogger = jest.spyOn(winston, 'createLogger');
    // Below the level of the logger: it builds the root logger and writes nothing.
    buildLogger('api').debug('build the root logger');
    const root = createLogger.mock.results[0]?.value as winston.Logger;
    createLogger.mockRestore();
    return root;
  };

  afterEach(async () => {
    logger.close();
    logs.disable();
    await provider.shutdown();
    await tracing.shutdown();
  });

  it('should carry the identifiers of the active span only on the exported record', async () => {
    const logged = new Promise<void>((resolve) => {
      otlpTransport.once('logged', () => {
        resolve();
      });
    });

    const spanContext = trace
      .getTracer('test')
      .startActiveSpan('operation', (span) => {
        logger.info({ message: 'Bed created' });
        span.end();
        return span.spanContext();
      });
    await logged;

    const [record] = exporter.getFinishedLogRecords();
    expect(record?.spanContext?.traceId).toBe(spanContext.traceId);
    expect(record?.spanContext?.spanId).toBe(spanContext.spanId);
    expect(fileLikeEntries).toHaveLength(1);
    expect(Object.keys(fileLikeEntries[0] as object)).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/trace|span/i)])
    );
  });
});
