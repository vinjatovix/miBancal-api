// Symbol keys stay out of the JSON, console and MongoDB log formats, which only
// read string keys, so these fields reach the OTLP export alone.
export const RAW_ERROR = Symbol.for('agro.telemetry.error');
export const TELEMETRY_ATTRIBUTES = Symbol.for('agro.telemetry.attributes');

export type TelemetryAttributes = Readonly<
  Record<string, string | number | boolean>
>;

export type TelemetryMeta = {
  readonly [TELEMETRY_ATTRIBUTES]: TelemetryAttributes;
};

export const withTelemetryAttributes = (
  attributes: TelemetryAttributes
): TelemetryMeta => ({ [TELEMETRY_ATTRIBUTES]: attributes });
