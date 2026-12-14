import { RAW_ERROR } from '../../../../../src/Contexts/shared/plugins/telemetryFields.js';

export type WinstonEntry = Record<string | symbol, unknown> & {
  level: string;
  message: string;
};

type WinstonEntryOverrides = {
  level?: string;
  message?: string;
  service?: unknown;
  meta?: Record<string, unknown>;
  rawError?: unknown;
};

const rawErrorField = (
  overrides: WinstonEntryOverrides
): Record<symbol, unknown> =>
  'rawError' in overrides ? { [RAW_ERROR]: overrides.rawError } : {};

export const buildWinstonEntry = (
  overrides: WinstonEntryOverrides = {}
): WinstonEntry => ({
  level: overrides.level ?? 'info',
  message: overrides.message ?? 'Something happened',
  service: 'service' in overrides ? overrides.service : 'bedsController',
  timestamp: '2026-12-11T10:00:00.000Z',
  ...overrides.meta,
  ...rawErrorField(overrides)
});
