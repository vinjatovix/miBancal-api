import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace';

import { ExportOutageNotice } from './ExportOutageNotice.js';

type ExportResultCallback = Parameters<SpanExporter['export']>[1];

export class OutageNoticingSpanExporter implements SpanExporter {
  private readonly notice = new ExportOutageNotice('Trace');

  constructor(private readonly inner: SpanExporter) {}

  export(spans: ReadableSpan[], resultCallback: ExportResultCallback): void {
    this.inner.export(spans, (result) => {
      this.notice.record(result);
      resultCallback(result);
    });
  }

  shutdown(): Promise<void> {
    return this.inner.shutdown();
  }

  forceFlush(): Promise<void> {
    return this.inner.forceFlush?.() ?? Promise.resolve();
  }
}
