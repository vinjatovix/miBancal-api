import { ExportOutageNotice } from '../../../../../src/Contexts/shared/infrastructure/telemetry/ExportOutageNotice.js';
import { REDACTED } from '../../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import { seeded } from '../../plugins/masking/__fixtures__/seededValues.js';
import {
  EXPORT_FAILED,
  EXPORT_FAILURE,
  EXPORT_SUCCEEDED
} from './__fixtures__/fakeLogExporter.js';
import {
  type CapturedTelemetryNotices,
  captureTelemetryNotices
} from './__fixtures__/telemetryNotices.js';

const LOG_OUTAGE_NOTICE = 'Log export to the OTLP endpoint is failing';
const LOG_RECOVERY_NOTICE = 'Log export to the OTLP endpoint has recovered';
const METRIC_OUTAGE_NOTICE = 'Metric export to the OTLP endpoint is failing';
const METRIC_RECOVERY_NOTICE =
  'Metric export to the OTLP endpoint has recovered';

describe('ExportOutageNotice', () => {
  let captured: CapturedTelemetryNotices;

  beforeEach(() => {
    captured = captureTelemetryNotices();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const messages = (): unknown[] =>
    captured.notices().map((notice) => notice.message);

  it('should warn once with the fixed message, the signal and the cause when an export fails', () => {
    const notice = new ExportOutageNotice('Log');

    notice.record(EXPORT_FAILED);

    expect(captured.notices()).toEqual([
      expect.objectContaining({
        level: 'warn',
        service: 'telemetry',
        message: LOG_OUTAGE_NOTICE,
        signal: 'Log',
        cause: EXPORT_FAILURE.message
      })
    ]);
  });

  it('should stay silent on the failures that follow the first one', () => {
    const notice = new ExportOutageNotice('Metric');

    notice.record(EXPORT_FAILED);
    notice.record(EXPORT_FAILED);
    notice.record(EXPORT_FAILED);

    expect(messages()).toEqual([METRIC_OUTAGE_NOTICE]);
  });

  it('should say once that the export recovered after an outage', () => {
    const notice = new ExportOutageNotice('Metric');
    notice.record(EXPORT_FAILED);

    notice.record(EXPORT_SUCCEEDED);
    notice.record(EXPORT_SUCCEEDED);

    expect(captured.notices()).toEqual([
      expect.objectContaining({ message: METRIC_OUTAGE_NOTICE }),
      expect.objectContaining({
        level: 'info',
        message: METRIC_RECOVERY_NOTICE,
        signal: 'Metric'
      })
    ]);
  });

  it('should stay silent while every export succeeds', () => {
    const notice = new ExportOutageNotice('Log');

    notice.record(EXPORT_SUCCEEDED);
    notice.record(EXPORT_SUCCEEDED);

    expect(captured.lines()).toEqual([]);
  });

  it('should warn without a cause when the failure carries no error', () => {
    const notice = new ExportOutageNotice('Metric');

    notice.record({ code: 1 });

    expect(captured.notices()[0]).not.toHaveProperty('cause');
  });

  it('should mask personal data in the cause', () => {
    const notice = new ExportOutageNotice('Log');

    notice.record({ code: 1, error: new TypeError(`401 for ${seeded.email}`) });

    expect(captured.notices()[0]).toMatchObject({
      cause: `401 for ${REDACTED}`
    });
    expect(captured.lines().join('')).not.toContain(seeded.email);
  });

  it('should keep the outage of each signal apart', () => {
    const logNotice = new ExportOutageNotice('Log');
    const metricNotice = new ExportOutageNotice('Metric');

    logNotice.record(EXPORT_FAILED);
    metricNotice.record(EXPORT_FAILED);
    logNotice.record(EXPORT_SUCCEEDED);

    expect(messages()).toEqual([
      LOG_OUTAGE_NOTICE,
      METRIC_OUTAGE_NOTICE,
      LOG_RECOVERY_NOTICE
    ]);
  });

  it('should write nothing through the other console methods', () => {
    const others = ['warn', 'info', 'error'].map((method) =>
      jest.spyOn(console, method as 'warn')
    );

    new ExportOutageNotice('Trace').record(EXPORT_FAILED);

    others.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });
});
