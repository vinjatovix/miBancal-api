export type RejectField = (field: string, reason: string) => never;

export const SOURCES_MAX = 200;

export const normaliseCitations = (
  sources: readonly string[],
  text: (value: string, field: string) => string,
  reject: RejectField
): string[] => {
  if (sources.length > SOURCES_MAX) {
    reject('sources', `cannot exceed ${SOURCES_MAX} citations`);
  }
  const trimmed = sources.map((source, index) =>
    text(source, `sources.${index}`)
  );
  const keys = new Set(trimmed.map((source) => source.toLowerCase()));
  if (keys.size !== trimmed.length) {
    reject('sources', 'cannot repeat a citation');
  }
  return trimmed;
};
