import { createError } from '../../shared/errors/index.js';

const REDACTED = '[REDACTED]';
const MONGO_URI = /mongodb(?:\+srv)?:\/\/\S+/g;
const CREDENTIALS = /^mongodb(?:\+srv)?:\/\/([^/?@]*)@/;
const STACK_FRAME = /^\s+at /;

export const mongoUriCredentials = (uri: string): string[] => {
  const credentials = CREDENTIALS.exec(uri)?.[1];
  if (credentials === undefined) return [];

  return credentials
    .split(':')
    .flatMap((part) => [part, decodeURIComponent(part)]);
};

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const textOf = (error: Error): string =>
  error instanceof AggregateError && error.message === ''
    ? error.errors.map(messageOf).join('; ')
    : error.message;

const describe = (error: unknown): string => {
  if (!(error instanceof Error)) return String(error);

  const { code, codeName } = error as { code?: unknown; codeName?: unknown };
  const identifiers = [code, codeName].filter(
    (value) => typeof value === 'number' || typeof value === 'string'
  );
  const suffix = identifiers.length > 0 ? ` (${identifiers.join(', ')})` : '';

  return `${error.name}${suffix}: ${textOf(error)}`;
};

const redact = (text: string, secrets: readonly string[]): string =>
  secrets
    .filter((secret) => secret !== '')
    // A password can contain the user: the short one first would leave the rest.
    .toSorted((a, b) => b.length - a.length)
    .reduce(
      (safe, secret) => safe.replaceAll(secret, REDACTED),
      text.replaceAll(MONGO_URI, REDACTED)
    );

const framesOf = (error: unknown): string[] =>
  error instanceof Error
    ? (error.stack ?? '').split('\n').filter((line) => STACK_FRAME.test(line))
    : [];

/**
 * A new error that can be logged. Its text keeps the class and the codes of
 * the original, because a console shows only the text.
 */
export const withoutSecrets = (
  error: unknown,
  secrets: readonly string[]
): Error => {
  const message = redact(describe(error), secrets);
  const safe = createError.internal(message);
  safe.stack = [message, ...framesOf(error)].join('\n');

  return safe;
};
