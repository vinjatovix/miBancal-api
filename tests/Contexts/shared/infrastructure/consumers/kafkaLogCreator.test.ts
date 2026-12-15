import { type LogEntry, logLevel } from 'kafkajs';

import { kafkaLogCreator } from '../../../../../src/Contexts/shared/infrastructure/consumers/kafkaLogCreator.js';
import { fakeLogger } from '../mailer/fakeLogger.js';

const KAFKA_TIMESTAMP = '2026-12-14T10:00:00.000Z';

const HEARTBEAT_RESPONSE = 'Response Heartbeat(key: 12, version: 3)';

const buildKafkaEntry = (
  level: logLevel,
  log: Record<string, unknown> = {},
  namespace = 'Connection'
): LogEntry => ({
  namespace,
  level,
  label: logLevel[level],
  log: { timestamp: KAFKA_TIMESTAMP, message: 'Connection timeout', ...log }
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
          'Connection timeout',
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
          'Connection timeout',
          { namespace: 'Connection', groupId: 'agro-consumers' }
        ]
      ]);
    }
  );

  it('should keep the kafkajs message without the namespace prefix', () => {
    const logger = fakeLogger();

    kafkaLogCreator(logger)(logLevel.INFO)(buildKafkaEntry(logLevel.INFO));

    expect(logger.info.mock.calls[0]?.[0]).toBe('Connection timeout');
  });

  it('should pass a broker error reply that kafkajs rethrows to the logger as a warning', () => {
    const logger = fakeLogger();
    const rebalancing = 'The group is rebalancing, so a rejoin is needed';

    kafkaLogCreator(logger)(logLevel.INFO)(
      buildKafkaEntry(logLevel.ERROR, {
        message: HEARTBEAT_RESPONSE,
        error: rebalancing,
        correlationId: 19
      })
    );

    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.warn.mock.calls).toEqual([
      [
        HEARTBEAT_RESPONSE,
        rebalancing,
        { namespace: 'Connection', correlationId: 19 }
      ]
    ]);
  });

  it('should keep a broker reply logged outside the connection as an error', () => {
    const logger = fakeLogger();

    kafkaLogCreator(logger)(logLevel.INFO)(
      buildKafkaEntry(
        logLevel.ERROR,
        { message: HEARTBEAT_RESPONSE, error: 'no leader' },
        'Producer'
      )
    );

    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('should keep a successful broker reply at the debug level', () => {
    const logger = fakeLogger();

    kafkaLogCreator(logger)(logLevel.DEBUG)(
      buildKafkaEntry(logLevel.DEBUG, { message: HEARTBEAT_RESPONSE })
    );

    expect(logger.debug).toHaveBeenCalledTimes(1);
    expect(logger.warn).not.toHaveBeenCalled();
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
