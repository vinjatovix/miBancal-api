import type { Mock } from 'vitest';

import { OutageNoticingSpanExporter } from '../../../../../src/Contexts/shared/infrastructure/telemetry/OutageNoticingSpanExporter.js';
import {
  EXPORT_FAILED,
  EXPORT_FAILURE,
  EXPORT_SUCCEEDED
} from './__fixtures__/fakeLogExporter.js';
import {
  buildFakeSpanExporter,
  buildReadableSpan,
  type FakeSpanExporter
} from './__fixtures__/spanFixtures.js';
import { captureNoticesByLevel } from './__fixtures__/telemetryNotices.js';

describe('OutageNoticingSpanExporter', () => {
  let inner: FakeSpanExporter;
  let exporter: OutageNoticingSpanExporter;
  let warn: Mock;
  let info: Mock;

  beforeEach(() => {
    inner = buildFakeSpanExporter();
    exporter = new OutageNoticingSpanExporter(inner);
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

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ cause: EXPORT_FAILURE.message })
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Trace export'),
      expect.objectContaining({ signal: 'Trace' })
    );
    expect(info).not.toHaveBeenCalled();
  });

  it('should say once that the export recovered, then warn on a new outage', () => {
    inner.answerWith(EXPORT_FAILED);
    exportOnce();
    inner.answerWith(EXPORT_SUCCEEDED);
    exportOnce();
    exportOnce();
    inner.answerWith(EXPORT_FAILED);

    exportOnce();

    expect(info).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('should stay silent while every export succeeds', () => {
    exportOnce();

    expect(warn).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it.each([
    ['a success', EXPORT_SUCCEEDED],
    ['a failure', EXPORT_FAILED]
  ])('should hand %s back to the processor unchanged', (_case, result) => {
    inner.answerWith(result);

    expect(exportOnce()).toHaveBeenCalledWith(result);
  });

  it('should pass the spans on and delegate shutdown and flush', async () => {
    const spans = [buildReadableSpan()];

    exporter.export(spans, vi.fn());
    await exporter.forceFlush();
    await exporter.shutdown();

    expect(inner.export).toHaveBeenCalledWith(spans, expect.any(Function));
    expect(inner.forceFlush).toHaveBeenCalledTimes(1);
    expect(inner.shutdown).toHaveBeenCalledTimes(1);
  });
});
