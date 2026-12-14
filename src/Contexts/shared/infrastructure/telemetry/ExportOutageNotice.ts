import { maskText } from '../../plugins/masking/maskText.js';

export type ExportedSignal = 'Log' | 'Metric' | 'Trace';

export type ExportResult = { code: number; error?: Error };

// ExportResultCode.SUCCESS, compared by value so that this module never loads
// the SDK at run time in a process that does not export.
const EXPORT_SUCCESS_CODE = 0;

const NOTICES: Record<ExportedSignal, { outage: string; recovery: string }> = {
  Log: {
    outage:
      '[telemetry] Log export to the OTLP endpoint is failing; the process keeps running and retries with each batch.',
    recovery: '[telemetry] Log export to the OTLP endpoint has recovered.'
  },
  Metric: {
    outage:
      '[telemetry] Metric export to the OTLP endpoint is failing; the process keeps running and retries on the next export.',
    recovery: '[telemetry] Metric export to the OTLP endpoint has recovered.'
  },
  Trace: {
    outage:
      '[telemetry] Trace export to the OTLP endpoint is failing; the process keeps running and retries with each batch.',
    recovery: '[telemetry] Trace export to the OTLP endpoint has recovered.'
  }
};

// Notices go to the console, not to Winston: a log entry about the outage
// would only join the queue that cannot be sent.
export class ExportOutageNotice {
  private inOutage = false;

  constructor(private readonly signal: ExportedSignal) {}

  record(result: ExportResult): void {
    const succeeded = Number(result.code) === EXPORT_SUCCESS_CODE;
    if (!succeeded && !this.inOutage) {
      this.inOutage = true;
      const reason = result.error
        ? ` Cause: ${maskText(result.error.message)}`
        : '';
      console.warn(`${NOTICES[this.signal].outage}${reason}`);
      return;
    }
    if (succeeded && this.inOutage) {
      this.inOutage = false;
      console.info(NOTICES[this.signal].recovery);
    }
  }
}
