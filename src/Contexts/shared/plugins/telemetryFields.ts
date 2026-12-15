// Symbol keys stay out of the JSON and MongoDB log formats, which only read
// string keys: the raw error reaches the OTLP export alone, and the
// console-only text reaches the console line alone.
export const RAW_ERROR = Symbol.for('agro.telemetry.error');
export const LOCAL_CONSOLE_TEXT = Symbol.for('agro.log.localConsoleText');
