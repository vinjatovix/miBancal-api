import type { Mock } from 'vitest';

import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/index.js';

type LogArguments = [
  message: string,
  error?: unknown,
  meta?: Record<string, unknown>
];

type LogMock = Mock<(...args: LogArguments) => void>;

export type FakeLogger = { [K in keyof AppLogger]: LogMock };

export const fakeLogger = (): FakeLogger => ({
  debug: vi.fn<(...args: LogArguments) => void>(),
  info: vi.fn<(...args: LogArguments) => void>(),
  warn: vi.fn<(...args: LogArguments) => void>(),
  error: vi.fn<(...args: LogArguments) => void>()
});

/** The message of the first call to one log level. */
export const firstMessage = (mock: LogMock): string =>
  mock.mock.calls[0]?.[0] ?? '';

const withErrorText = (_key: string, value: unknown): unknown =>
  value instanceof Error
    ? { name: value.name, message: value.message, stack: value.stack }
    : value;

export const everythingLogged = (logger: FakeLogger): string =>
  JSON.stringify(
    Object.values(logger).flatMap((mock) => mock.mock.calls),
    withErrorText
  );
