import { writeTelemetryNotice } from './writeTelemetryNotice.js';

export type ExportedSignal = 'Log' | 'Metric' | 'Trace';

export type ExportResult = { code: number; error?: Error };

// ExportResultCode.SUCCESS, compared by value so that this module never loads
// the SDK at run time in a process that does not export.
const EXPORT_SUCCESS_CODE = 0;

const NOTICES: Record<ExportedSignal, { outage: string; recovery: string }> = {
  Log: {
    outage: 'Log export to the OTLP endpoint is failing',
    recovery: 'Log export to the OTLP endpoint has recovered'
  },
  Metric: {
    outage: 'Metric export to the OTLP endpoint is failing',
    recovery: 'Metric export to the OTLP endpoint has recovered'
  },
  Trace: {
    outage: 'Trace export to the OTLP endpoint is failing',
    recovery: 'Trace export to the OTLP endpoint has recovered'
  }
};

export class ExportOutageNotice {
  private inOutage = false;

  constructor(private readonly signal: ExportedSignal) {}

  record(result: ExportResult): void {
    const succeeded = Number(result.code) === EXPORT_SUCCESS_CODE;
    if (!succeeded && !this.inOutage) {
      this.inOutage = true;
      writeTelemetryNotice('warn', NOTICES[this.signal].outage, {
        signal: this.signal,
        ...(result.error && { cause: result.error.message })
      });
      return;
    }
    if (succeeded && this.inOutage) {
      this.inOutage = false;
      writeTelemetryNotice('info', NOTICES[this.signal].recovery, {
        signal: this.signal
      });
    }
  }
}
