export const parseAllowedOrigins = (config: string): string[] =>
  config
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
