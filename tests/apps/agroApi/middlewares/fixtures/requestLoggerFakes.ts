import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';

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
  debug: jest.Mock<void, Parameters<AppLogger['debug']>>;
  info: jest.Mock<void, Parameters<AppLogger['info']>>;
  warn: jest.Mock<void, Parameters<AppLogger['warn']>>;
  error: jest.Mock<void, Parameters<AppLogger['error']>>;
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
  debug: jest.fn<void, Parameters<AppLogger['debug']>>(),
  info: jest.fn<void, Parameters<AppLogger['info']>>(),
  warn: jest.fn<void, Parameters<AppLogger['warn']>>(),
  error: jest.fn<void, Parameters<AppLogger['error']>>()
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
