import type {
  LogRecordExporter,
  ReadableLogRecord
} from '@opentelemetry/sdk-logs';

type ExportResultCallback = Parameters<LogRecordExporter['export']>[1];
type ExportResult = Parameters<ExportResultCallback>[0];

// ExportResultCode.SUCCESS, compared by value so that this module never loads
// the SDK at run time in a process that does not export.
const EXPORT_SUCCESS_CODE = 0;

const OUTAGE_NOTICE =
  '[telemetry] Log export to the OTLP endpoint is failing; the process keeps running and retries with each batch.';
const RECOVERY_NOTICE =
  '[telemetry] Log export to the OTLP endpoint has recovered.';

// Notices go to the console, not to Winston: a log entry about the outage
// would only join the queue that cannot be sent.
export class OutageNoticingLogExporter implements LogRecordExporter {
  private inOutage = false;

  constructor(private readonly inner: LogRecordExporter) {}

  export(
    records: ReadableLogRecord[],
    resultCallback: ExportResultCallback
  ): void {
    this.inner.export(records, (result) => {
      this.notice(result);
      resultCallback(result);
    });
  }

  shutdown(): Promise<void> {
    return this.inner.shutdown();
  }

  forceFlush(): Promise<void> {
    return this.inner.forceFlush();
  }

  private notice(result: ExportResult): void {
    const succeeded = Number(result.code) === EXPORT_SUCCESS_CODE;
    if (!succeeded && !this.inOutage) {
      this.inOutage = true;
      const reason = result.error ? ` Cause: ${result.error.message}` : '';
      console.warn(`${OUTAGE_NOTICE}${reason}`);
      return;
    }
    if (succeeded && this.inOutage) {
      this.inOutage = false;
      console.info(RECOVERY_NOTICE);
    }
  }
}
