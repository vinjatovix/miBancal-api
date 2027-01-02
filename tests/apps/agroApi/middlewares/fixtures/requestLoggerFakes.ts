import { EventEmitter } from 'node:events';

import type { Request, Response } from 'express';
import type { Mock } from 'vitest';

import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';

type FakeRequestOverrides = {
  method?: string;
  path?: string;
  originalUrl?: string;
  baseUrl?: string;
  routePath?: string;
  headers?: Record<string, string>;
  ip?: string;
};

type FakeResponseOverrides = { statusCode?: number; writableEnded?: boolean };

export type FakeResponse = EventEmitter & {
  statusCode: number;
  writableEnded: boolean;
};

export type RecordingLogger = {
  debug: Mock<(...args: Parameters<AppLogger['debug']>) => void>;
  info: Mock<(...args: Parameters<AppLogger['info']>) => void>;
  warn: Mock<(...args: Parameters<AppLogger['warn']>) => void>;
  error: Mock<(...args: Parameters<AppLogger['error']>) => void>;
};

export const buildFakeRequest = (
  overrides: FakeRequestOverrides = {}
): Request => {
  const headers = overrides.headers ?? {};
  const path = overrides.path ?? '/api/v1/beds/123';

  return {
    method: overrides.method ?? 'GET',
    path,
    originalUrl: overrides.originalUrl ?? path,
    baseUrl: overrides.baseUrl ?? '',
    route:
      overrides.routePath === undefined
        ? undefined
        : { path: overrides.routePath },
    headers,
    ip: overrides.ip ?? '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
    get: (name: string) => headers[name.toLowerCase()]
  } as unknown as Request;
};

export const buildFakeResponse = (
  overrides: FakeResponseOverrides = {}
): FakeResponse =>
  Object.assign(new EventEmitter(), {
    statusCode: overrides.statusCode ?? 200,
    writableEnded: overrides.writableEnded ?? true
  });

export const asExpressResponse = (response: FakeResponse): Response =>
  response as unknown as Response;

export const buildRecordingLogger = (): RecordingLogger => ({
  debug: vi.fn<(...args: Parameters<AppLogger['debug']>) => void>(),
  info: vi.fn<(...args: Parameters<AppLogger['info']>) => void>(),
  warn: vi.fn<(...args: Parameters<AppLogger['warn']>) => void>(),
  error: vi.fn<(...args: Parameters<AppLogger['error']>) => void>()
});

const componentLoggers = new Map<string, RecordingLogger>();

/** Stands in for `buildLogger`: one recording logger per component name. */
export const componentLogger = (component: string): RecordingLogger => {
  const known = componentLoggers.get(component);
  if (known) {
    return known;
  }

  const logger = buildRecordingLogger();
  componentLoggers.set(component, logger);

  return logger;
};
