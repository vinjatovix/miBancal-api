import winston from 'winston';

import { writeTelemetryNotice } from '../../../../../src/Contexts/shared/infrastructure/telemetry/writeTelemetryNotice.js';
import { REDACTED } from '../../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import { seeded } from '../../plugins/masking/__fixtures__/seededValues.js';
import { captureTelemetryNotices } from './__fixtures__/telemetryNotices.js';

const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('writeTelemetryNotice', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should write each notice as one line that parses as one JSON object', () => {
    const captured = captureTelemetryNotices();

    writeTelemetryNotice('warn', 'Telemetry export could not start');

    expect(captured.lines()).toHaveLength(1);
    expect(captured.lines()[0]).not.toContain('\n');
    expect(() => captured.notices()).not.toThrow();
  });

  it('should carry the level, the telemetry service, an ISO timestamp, the message and the given fields', () => {
    const captured = captureTelemetryNotices();

    writeTelemetryNotice(
      'error',
      'Log export to the OTLP endpoint is failing',
      {
        signal: 'Log'
      }
    );

    const [notice] = captured.notices();
    expect(notice).toEqual({
      level: 'error',
      service: 'telemetry',
      timestamp: expect.stringMatching(ISO_8601) as unknown,
      message: 'Log export to the OTLP endpoint is failing',
      signal: 'Log'
    });
  });

  it('should mask a sensitive field and personal data in a cause', () => {
    const captured = captureTelemetryNotices();

    writeTelemetryNotice('warn', 'Telemetry export could not start', {
      password: seeded.secret,
      cause: `denied for ${seeded.email}`
    });

    const [notice] = captured.notices();
    expect(notice).toMatchObject({
      password: REDACTED,
      cause: `denied for ${REDACTED}`
    });
    expect(captured.lines().join('')).not.toContain(seeded.email);
    expect(captured.lines().join('')).not.toContain(seeded.secret);
  });

  it('should not pass through the application logger', () => {
    const createLogger = jest.spyOn(winston, 'createLogger');
    captureTelemetryNotices();

    writeTelemetryNotice(
      'info',
      'Metric export to the OTLP endpoint has recovered'
    );

    expect(createLogger).not.toHaveBeenCalled();
  });
});
