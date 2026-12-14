import { context } from '@opentelemetry/api';
import { isTracingSuppressed } from '@opentelemetry/core';
import type { MongoClient } from 'mongodb';
import winston from 'winston';

import { buildMongoTransport } from '../../../../src/Contexts/shared/plugins/logger.plugin.js';
import {
  startTestTracing,
  type TestTracing
} from '../infrastructure/telemetry/__fixtures__/testTracing.js';

const suppressedWrites: boolean[] = [];

class RecordingTransport extends winston.transports.Console {
  override log(_entry: unknown, done: () => void): void {
    suppressedWrites.push(isTracingSuppressed(context.active()));
    done();
  }
}

describe('MongoDB log transport tracing', () => {
  let tracing: TestTracing;

  beforeEach(() => {
    tracing = startTestTracing();
    suppressedWrites.length = 0;
    jest
      .spyOn(winston.transports, 'MongoDB')
      .mockImplementation(() => new RecordingTransport());
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await tracing.shutdown();
  });

  it('should write each entry with tracing suppressed and still report it written', () => {
    const transport = buildMongoTransport({} as MongoClient);
    const written = jest.fn();

    transport.log?.({ message: 'Bed created' }, written);

    expect(suppressedWrites).toEqual([true]);
    expect(written).toHaveBeenCalledTimes(1);
  });
});
