import type {
  LogRecordExporter,
  ReadableLogRecord
} from '@opentelemetry/sdk-logs';

import { ExportOutageNotice } from './ExportOutageNotice.js';

type ExportResultCallback = Parameters<LogRecordExporter['export']>[1];

export class OutageNoticingLogExporter implements LogRecordExporter {
  private readonly notice = new ExportOutageNotice('Log');

  constructor(private readonly inner: LogRecordExporter) {}

  export(
    records: ReadableLogRecord[],
    resultCallback: ExportResultCallback
  ): void {
    this.inner.export(records, (result) => {
      this.notice.record(result);
      resultCallback(result);
    });
  }

  shutdown(): Promise<void> {
    return this.inner.shutdown();
  }

  forceFlush(): Promise<void> {
    return this.inner.forceFlush();
  }
}
