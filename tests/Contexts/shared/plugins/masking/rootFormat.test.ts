import { Writable } from 'node:stream';

import { logs } from '@opentelemetry/api';
import {
  LoggerProvider,
  SimpleLogRecordProcessor
} from '@opentelemetry/sdk-logs';
import { OpenTelemetryTransportV3 } from '@opentelemetry/winston-transport';
import winston from 'winston';

import { formatConsoleLine } from '../../../../../src/Contexts/shared/plugins/consoleLineFormat.js';
import { rootFormat } from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { REDACTED } from '../../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import { MASKING_FAILED } from '../../../../../src/Contexts/shared/plugins/masking/maskLogEntry.js';
import { otlpEntryFormat } from '../../../../../src/Contexts/shared/plugins/otlpEntryFormat.js';
import {
  LOCAL_CONSOLE_TEXT,
  RAW_ERROR
} from '../../../../../src/Contexts/shared/plugins/telemetryFields.js';
import {
  buildFakeLogExporter,
  type FakeLogExporter
} from '../../infrastructure/telemetry/__fixtures__/fakeLogExporter.js';
import { deepFreeze, seeded } from './__fixtures__/seededValues.js';

const LEVELS = ['debug', 'info', 'warn', 'error'] as const;

type Level = (typeof LEVELS)[number];

type Outputs = {
  console: string[];
  json: string[];
  exporter: FakeLogExporter;
};

const sink = (lines: string[]): Writable =>
  new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(chunk.toString());
      done();
    }
  });

const categories = {
  password: seeded.secret,
  refreshToken: seeded.linkToken,
  authorization: seeded.secret,
  cookie: seeded.secret,
  clientSecret: seeded.secret,
  'x-api-key': seeded.secret,
  email: seeded.email,
  latitude: seeded.latitude,
  longitude: seeded.longitude,
  position: [seeded.latitude, seeded.longitude],
  coordinates: { lat: seeded.latitude },
  username: seeded.username
};

const freeText = `${seeded.email} ${seeded.jwt} /activate?token=${seeded.linkToken}`;

const forbidden = [
  seeded.email,
  seeded.jwt,
  seeded.linkToken,
  seeded.secret,
  seeded.username,
  String(seeded.latitude),
  String(seeded.longitude)
];

describe('root log format', () => {
  let outputs: Outputs;
  let provider: LoggerProvider;
  let otlp: OpenTelemetryTransportV3;
  let logger: winston.Logger;

  beforeEach(() => {
    outputs = { console: [], json: [], exporter: buildFakeLogExporter() };
    provider = new LoggerProvider({
      processors: [new SimpleLogRecordProcessor({ exporter: outputs.exporter })]
    });
    logs.setGlobalLoggerProvider(provider);
    otlp = new OpenTelemetryTransportV3({ format: otlpEntryFormat() });
    logger = winston.createLogger({
      level: 'debug',
      format: rootFormat(),
      transports: [
        new winston.transports.Stream({
          stream: sink(outputs.console),
          format: winston.format.printf(formatConsoleLine)
        }),
        new winston.transports.Stream({
          stream: sink(outputs.json),
          format: winston.format.combine(
            winston.format.timestamp(),
            winston.format.json()
          )
        }),
        otlp
      ]
    });
  });

  afterEach(async () => {
    logger.close();
    logs.disable();
    await provider.shutdown();
  });

  const emit = async (
    level: Level,
    entry: Record<string | symbol, unknown>
  ): Promise<void> => {
    const exported = new Promise<void>((resolve) => {
      otlp.once('logged', () => {
        resolve();
      });
    });
    logger.log({ level, service: 'maskingTest', message: 'Seeded', ...entry });
    await exported;
    await new Promise((resolve) => setImmediate(resolve));
  };

  const exportedRecords = (): string =>
    JSON.stringify(
      outputs.exporter.export.mock.calls.flatMap(([records]) =>
        records.map(({ body, attributes }) => ({ body, attributes }))
      )
    );

  const everyOutput = (): string[] => [
    outputs.console.join(''),
    outputs.json.join(''),
    exportedRecords()
  ];

  const expectNothingSeeded = (): void => {
    for (const output of everyOutput()) {
      expect(output).not.toBe('');
      for (const value of forbidden) expect(output).not.toContain(value);
    }
  };

  const errorEntry = (error: unknown): Record<string | symbol, unknown> => ({
    error: error instanceof Error ? error.stack : error,
    [RAW_ERROR]: error
  });

  it.each(LEVELS)(
    'should hide every sensitive category in every output at %s',
    async (level) => {
      await emit(level, deepFreeze({ ...categories, nested: [categories] }));

      expectNothingSeeded();
      expect(everyOutput().every((out) => out.includes(REDACTED))).toBe(true);
    }
  );

  it.each(LEVELS)(
    'should apply the text rules to message and error text at %s',
    async (level) => {
      const error = new TypeError(freeText);

      await emit(level, { message: freeText, ...errorEntry(error) });

      expectNothingSeeded();
      const [records] = outputs.exporter.export.mock.calls[0] ?? [];
      expect(records?.[0]?.attributes).toMatchObject({
        'exception.message': expect.stringContaining(REDACTED) as string,
        'exception.stacktrace': expect.stringContaining(REDACTED) as string
      });
      expect(error.message).toBe(freeText);
    }
  );

  it('should mask the fields of a value that is not an error', async () => {
    await emit('error', errorEntry({ password: seeded.secret }));

    expectNothingSeeded();
  });

  it('should mask the extra arguments winston keeps aside', () => {
    const splat = Symbol.for('splat');

    const masked = rootFormat().transform({
      level: 'info',
      message: 'Seeded',
      [splat]: [{ password: seeded.secret }]
    }) as winston.Logform.TransformableInfo;

    expect(masked[splat]).toEqual([{ password: REDACTED }]);
  });

  it('should leave the application object as it was', async () => {
    const user = { email: seeded.email };

    await emit('info', { user });

    expect(user).toEqual({ email: seeded.email });
  });

  it('should keep the console-only text out of the other outputs', async () => {
    await emit('info', { [LOCAL_CONSOLE_TEXT]: `to: ${seeded.email}` });

    expect(outputs.console.join('')).toContain(seeded.email);
    expect(outputs.json.join('')).not.toContain(seeded.email);
    expect(exportedRecords()).not.toContain(seeded.email);
  });

  it('should withhold the whole entry when masking fails', async () => {
    const hostile = {
      get detail(): string {
        throw new TypeError(seeded.secret);
      }
    };

    await emit('warn', { password: seeded.secret, hostile });

    expect(JSON.parse(outputs.json[0] ?? '{}')).toEqual({
      level: 'warn',
      service: 'maskingTest',
      message: MASKING_FAILED,
      timestamp: expect.any(String) as string
    });
    expectNothingSeeded();
  });
});
