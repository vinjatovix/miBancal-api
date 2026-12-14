import { logLevel } from 'kafkajs';

import { maskedKafkaLogCreator } from '../../../../../src/Contexts/shared/infrastructure/consumers/maskedKafkaLogCreator.js';
import { REDACTED } from '../../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import { seeded } from '../../plugins/masking/__fixtures__/seededValues.js';

describe('masked kafka log creator', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    [logLevel.ERROR, 'ERROR', 'error'],
    [logLevel.WARN, 'WARN', 'warn'],
    [logLevel.INFO, 'INFO', 'info']
  ] as const)(
    'should write one masked line for level %s',
    (level, label, method) => {
      const written = jest
        .spyOn(console, method)
        .mockImplementation(() => undefined);

      maskedKafkaLogCreator(logLevel.INFO)({
        namespace: 'Connection',
        level,
        label,
        log: {
          timestamp: '2026-12-14T10:00:00.000Z',
          message: 'Response rejected',
          error: `no group for ${seeded.email}`
        }
      });

      expect(written).toHaveBeenCalledTimes(1);
      expect(JSON.parse(String(written.mock.calls[0]?.[0]))).toEqual({
        level: method,
        logger: 'kafkajs',
        timestamp: '2026-12-14T10:00:00.000Z',
        message: '[Connection] Response rejected',
        error: `no group for ${REDACTED}`
      });
    }
  );

  it('should add no prefix to an entry without a namespace', () => {
    const written = jest
      .spyOn(console, 'info')
      .mockImplementation(() => undefined);

    maskedKafkaLogCreator(logLevel.INFO)({
      namespace: '',
      level: logLevel.INFO,
      label: 'INFO',
      log: { timestamp: '2026-12-14T10:00:00.000Z', message: 'Connected' }
    });

    expect(JSON.parse(String(written.mock.calls[0]?.[0]))).toMatchObject({
      message: 'Connected'
    });
  });
});
