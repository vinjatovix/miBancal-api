import type { NextFunction, Request, Response } from 'express';

import type { AppLogger } from '../../../Contexts/shared/plugins/logger.plugin.js';
import {
  type TelemetryAttributes,
  withTelemetryAttributes
} from '../../../Contexts/shared/plugins/telemetryFields.js';

const REDACTED_VALUE = '[REDACTED]';
const SENSITIVE_QUERY_PARAMS = new Set(['token']);

const REQUEST_ATTRIBUTE_NAMES = {
  method: 'http.request.method',
  route: 'http.route',
  statusCode: 'http.response.status_code',
  durationMs: 'http.server.request.duration_ms',
  requestId: 'request.id',
  aborted: 'http.request.aborted'
} as const;

// Never starts with `/`, so it cannot clash with a route template.
const UNMATCHED_ROUTE = 'unmatched';

const getClientIp = (req: Request): string => {
  const forwardedFor = req.headers['x-forwarded-for'];
  const headerIp = Array.isArray(forwardedFor)
    ? forwardedFor[0]
    : forwardedFor?.split(',')[0]?.trim();

  return headerIp ?? req.ip ?? req.socket.remoteAddress ?? 'unknown';
};

const getRegisteredRoutePath = (req: Request): string | undefined => {
  const routePath: unknown = (req.route as { path?: unknown } | undefined)
    ?.path;

  return typeof routePath === 'string' ? routePath : undefined;
};

const getRoutePath = (req: Request): string => {
  const routePath = getRegisteredRoutePath(req);

  if (routePath !== undefined) {
    return `${req.baseUrl}${routePath}` || req.path;
  }

  return req.path;
};

const getRouteTemplate = (req: Request): string => {
  const routePath = getRegisteredRoutePath(req);

  return routePath === undefined
    ? UNMATCHED_ROUTE
    : `${req.baseUrl}${routePath}`;
};

const getSanitizedQueryString = (req: Request): string => {
  const originalUrl = req.originalUrl;
  const queryIndex = originalUrl.indexOf('?');

  if (queryIndex === -1) {
    return '';
  }

  const searchParams = new URLSearchParams(originalUrl.slice(queryIndex + 1));

  for (const key of searchParams.keys()) {
    if (SENSITIVE_QUERY_PARAMS.has(key.toLowerCase())) {
      searchParams.set(key, REDACTED_VALUE);
    }
  }

  const queryString = searchParams.toString();

  return queryString ? `?${queryString}` : '';
};

const getLoggableUrl = (req: Request): string => {
  return `${getRoutePath(req)}${getSanitizedQueryString(req)}`;
};

const getRequestSource = (req: Request): string => {
  const parts = [
    req.get('origin') && `origin="${req.get('origin')}"`,
    req.get('referer') && `referer="${req.get('referer')}"`
  ].filter(Boolean);

  return parts.length > 0 ? ` ${parts.join(' ')}` : '';
};

const buildLogMessage = (
  req: Request,
  res: Response,
  elapsedMs: number
): string => {
  const clientIp = getClientIp(req);
  const userAgent = req.get('user-agent') ?? 'unknown';
  const requestId = req.get('x-request-id') ?? 'none';
  const url = getLoggableUrl(req);
  const source = getRequestSource(req);

  return `[request] ${clientIp} ${res.statusCode} ${req.method} ${url} ${elapsedMs.toFixed(2)}ms ua="${userAgent}" requestId=${requestId}${source}`;
};

const roundToHundredths = (value: number): number =>
  Math.round(value * 100) / 100;

const buildRequestAttributes = (
  req: Request,
  res: Response,
  elapsedMs: number,
  aborted: boolean
): TelemetryAttributes => {
  const requestId = req.get('x-request-id');

  return {
    [REQUEST_ATTRIBUTE_NAMES.method]: req.method,
    [REQUEST_ATTRIBUTE_NAMES.route]: getRouteTemplate(req),
    [REQUEST_ATTRIBUTE_NAMES.statusCode]: res.statusCode,
    [REQUEST_ATTRIBUTE_NAMES.durationMs]: roundToHundredths(elapsedMs),
    [REQUEST_ATTRIBUTE_NAMES.aborted]: aborted,
    ...(requestId ? { [REQUEST_ATTRIBUTE_NAMES.requestId]: requestId } : {})
  };
};

export const createRequestLoggerMiddleware =
  (logger: AppLogger) =>
  (req: Request, res: Response, next: NextFunction): void => {
    if (req.path === '/favicon.ico') {
      next();
      return;
    }

    const startedAt = process.hrtime.bigint();
    let logged = false;

    const logRequest = (aborted: boolean): void => {
      if (logged) {
        return;
      }

      logged = true;

      const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      const message = buildLogMessage(req, res, elapsedMs);
      const attributes = withTelemetryAttributes(
        buildRequestAttributes(req, res, elapsedMs, aborted)
      );

      if (aborted) {
        logger.warn(`${message} aborted=true`, undefined, attributes);
        return;
      }

      logger.info(message, attributes);
    };

    res.once('finish', () => {
      logRequest(false);
    });

    res.once('close', () => {
      if (!res.writableEnded) {
        logRequest(true);
      }
    });

    next();
  };
