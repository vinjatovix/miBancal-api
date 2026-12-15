import { maskRecord } from '../../plugins/masking/maskValue.js';

export type TelemetryNoticeLevel = 'info' | 'warn' | 'error';

const TELEMETRY_SERVICE = 'telemetry';

export const writeTelemetryNotice = (
  level: TelemetryNoticeLevel,
  message: string,
  fields: Record<string, unknown> = {}
): void => {
  // eslint-disable-next-line no-console -- export notices must never enter the export queue they report on
  console.log(
    JSON.stringify({
      level,
      service: TELEMETRY_SERVICE,
      timestamp: new Date().toISOString(),
      message,
      ...maskRecord(fields)
    })
  );
};
