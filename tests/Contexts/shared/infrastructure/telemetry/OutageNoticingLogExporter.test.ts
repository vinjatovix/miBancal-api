import type { Mock } from 'vitest';

import { OutageNoticingLogExporter } from '../../../../../src/Contexts/shared/infrastructure/telemetry/OutageNoticingLogExporter.js';
import {
  buildFakeLogExporter,
  buildLogRecord,
  EXPORT_FAILED,
  EXPORT_FAILURE,
  EXPORT_SUCCEEDED,
  type FakeLogExporter
} from './__fixtures__/fakeLogExporter.js';
import { captureNoticesByLevel } from './__fixtures__/telemetryNotices.js';

describe('OutageNoticingLogExporter', () => {
  let inner: FakeLogExporter;
  let exporter: OutageNoticingLogExporter;
  let warn: Mock;
  let info: Mock;

  beforeEach(() => {
    inner = buildFakeLogExporter();
    exporter = new OutageNoticingLogExporter(inner);
    ({ warn, info } = captureNoticesByLevel());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const exportOnce = (): Mock => {
    const resultCallback = vi.fn();
    exporter.export([], resultCallback);
    return resultCallback;
  };

  it('should warn once however many exports fail in a row', () => {
    inner.answerWith(EXPORT_FAILED);

    exportOnce();
    exportOnce();
    exportOnce();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(info).not.toHaveBeenCalled();
  });

  it('should name the cause of the failure in the warning', () => {
    inner.answerWith(EXPORT_FAILED);

    exportOnce();

    expect(warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ cause: EXPORT_FAILURE.message })
    );
  });

  it('should say once that the export recovered after an outage', () => {
    inner.answerWith(EXPORT_FAILED);
    exportOnce();
    inner.answerWith(EXPORT_SUCCEEDED);

    exportOnce();
    exportOnce();

    expect(info).toHaveBeenCalledTimes(1);
  });

  it('should warn again when a new outage starts after a recovery', () => {
    inner.answerWith(EXPORT_FAILED);
    exportOnce();
    inner.answerWith(EXPORT_SUCCEEDED);
    exportOnce();
    inner.answerWith(EXPORT_FAILED);

    exportOnce();

    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('should stay silent while every export succeeds', () => {
    exportOnce();
    exportOnce();

    expect(warn).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it.each([
    ['a success', EXPORT_SUCCEEDED],
    ['a failure', EXPORT_FAILED]
  ])('should hand %s back to the processor unchanged', (_case, result) => {
    inner.answerWith(result);

    const resultCallback = exportOnce();

    expect(resultCallback).toHaveBeenCalledWith(result);
  });

  it('should pass the records to the wrapped exporter', () => {
    const records = [
      buildLogRecord('Bed created'),
      buildLogRecord('Bed deleted')
    ];

    exporter.export(records, vi.fn());

    expect(inner.export).toHaveBeenCalledWith(records, expect.any(Function));
  });

  it('should delegate shutdown and flush to the wrapped exporter', async () => {
    await exporter.forceFlush();
    await exporter.shutdown();

    expect(inner.forceFlush).toHaveBeenCalledTimes(1);
    expect(inner.shutdown).toHaveBeenCalledTimes(1);
  });
});
