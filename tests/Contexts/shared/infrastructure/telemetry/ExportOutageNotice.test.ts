import { ExportOutageNotice } from '../../../../../src/Contexts/shared/infrastructure/telemetry/ExportOutageNotice.js';
import { REDACTED } from '../../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import { seeded } from '../../plugins/masking/__fixtures__/seededValues.js';
import {
  EXPORT_FAILED,
  EXPORT_FAILURE,
  EXPORT_SUCCEEDED
} from './__fixtures__/fakeLogExporter.js';

const LOG_OUTAGE_NOTICE =
  '[telemetry] Log export to the OTLP endpoint is failing; the process keeps running and retries with each batch.';
const LOG_RECOVERY_NOTICE =
  '[telemetry] Log export to the OTLP endpoint has recovered.';
const METRIC_OUTAGE_NOTICE =
  '[telemetry] Metric export to the OTLP endpoint is failing; the process keeps running and retries on the next export.';
const METRIC_RECOVERY_NOTICE =
  '[telemetry] Metric export to the OTLP endpoint has recovered.';

describe('ExportOutageNotice', () => {
  let warn: jest.SpyInstance;
  let info: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should warn once with the fixed text and the cause when an export fails', () => {
    const notice = new ExportOutageNotice('Log');

    notice.record(EXPORT_FAILED);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      `${LOG_OUTAGE_NOTICE} Cause: ${EXPORT_FAILURE.message}`
    );
  });

  it('should stay silent on the failures that follow the first one', () => {
    const notice = new ExportOutageNotice('Metric');

    notice.record(EXPORT_FAILED);
    notice.record(EXPORT_FAILED);
    notice.record(EXPORT_FAILED);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(info).not.toHaveBeenCalled();
  });

  it('should say once that the export recovered after an outage', () => {
    const notice = new ExportOutageNotice('Metric');
    notice.record(EXPORT_FAILED);

    notice.record(EXPORT_SUCCEEDED);
    notice.record(EXPORT_SUCCEEDED);

    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith(METRIC_RECOVERY_NOTICE);
  });

  it('should stay silent while every export succeeds', () => {
    const notice = new ExportOutageNotice('Log');

    notice.record(EXPORT_SUCCEEDED);
    notice.record(EXPORT_SUCCEEDED);

    expect(warn).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it('should warn without a cause when the failure carries no error', () => {
    const notice = new ExportOutageNotice('Metric');

    notice.record({ code: 1 });

    expect(warn).toHaveBeenCalledWith(METRIC_OUTAGE_NOTICE);
  });

  it('should mask personal data in the cause', () => {
    const notice = new ExportOutageNotice('Log');

    notice.record({ code: 1, error: new TypeError(`401 for ${seeded.email}`) });

    expect(String(warn.mock.calls)).toContain(`Cause: 401 for ${REDACTED}`);
    expect(String(warn.mock.calls)).not.toContain(seeded.email);
  });

  it('should keep the outage of each signal apart', () => {
    const logNotice = new ExportOutageNotice('Log');
    const metricNotice = new ExportOutageNotice('Metric');

    logNotice.record(EXPORT_FAILED);
    metricNotice.record(EXPORT_FAILED);
    logNotice.record(EXPORT_SUCCEEDED);

    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(LOG_OUTAGE_NOTICE)
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(METRIC_OUTAGE_NOTICE)
    );
    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith(LOG_RECOVERY_NOTICE);
  });
});
