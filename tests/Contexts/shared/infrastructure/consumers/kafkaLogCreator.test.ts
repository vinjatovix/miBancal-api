import { type LogEntry, logLevel } from 'kafkajs';

import { kafkaLogCreator } from '../../../../../src/Contexts/shared/infrastructure/consumers/kafkaLogCreator.js';
import { fakeLogger } from '../mailer/fakeLogger.js';

const KAFKA_TIMESTAMP = '2026-12-14T10:00:00.000Z';

const buildKafkaEntry = (
  level: logLevel,
  log: Record<string, unknown> = {}
): LogEntry => ({
  namespace: 'Connection',
  level,
  label: logLevel[level],
  log: { timestamp: KAFKA_TIMESTAMP, message: 'Response rejected', ...log }
});

describe('kafka log creator', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    [logLevel.ERROR, 'error'],
    [logLevel.WARN, 'warn']
  ] as const)(
    'should pass a kafkajs level %s entry to the logger with its error apart',
    (level, method) => {
      const logger = fakeLogger();
      const failure = new TypeError('broker unavailable');

      kafkaLogCreator(logger)(logLevel.INFO)(
        buildKafkaEntry(level, { error: failure, broker: 'kafka:9092' })
      );

      expect(logger[method].mock.calls).toEqual([
        [
          'Response rejected',
          failure,
          { namespace: 'Connection', broker: 'kafka:9092' }
        ]
      ]);
    }
  );

  it.each([
    [logLevel.INFO, 'info'],
    [logLevel.DEBUG, 'debug']
  ] as const)(
    'should pass a kafkajs level %s entry to the logger with its fields',
    (level, method) => {
      const logger = fakeLogger();

      kafkaLogCreator(logger)(logLevel.DEBUG)(
        buildKafkaEntry(level, { groupId: 'agro-consumers' })
      );

      expect(logger[method].mock.calls).toEqual([
        [
          'Response rejected',
          { namespace: 'Connection', groupId: 'agro-consumers' }
        ]
      ]);
    }
  );

  it('should keep the kafkajs message without the namespace prefix', () => {
    const logger = fakeLogger();

    kafkaLogCreator(logger)(logLevel.INFO)(buildKafkaEntry(logLevel.INFO));

    expect(logger.info.mock.calls[0]?.[0]).toBe('Response rejected');
  });

  it('should write nothing to the console', () => {
    const consoleSpies = ['info', 'warn', 'error', 'log'].map((method) =>
      jest.spyOn(console, method as 'info')
    );

    kafkaLogCreator(fakeLogger())(logLevel.INFO)(
      buildKafkaEntry(logLevel.ERROR, { error: 'no leader' })
    );

    consoleSpies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });
});
