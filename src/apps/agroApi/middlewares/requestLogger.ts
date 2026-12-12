import type { NextFunction, Request, Response } from 'express';

import type { AppLogger } from '../../../Contexts/shared/plugins/logger.plugin.js';
import {
  type TelemetryAttributes,
  withTelemetryAttributes
} from '../../../Contexts/shared/plugins/telemetryFields.js';
import {
  getClientAddress,
  getLoggableUrl,
  getRouteTemplate
} from './helpers/index.js';

const REQUEST_ATTRIBUTE_NAMES = {
  method: 'http.request.method',
  route: 'http.route',
  statusCode: 'http.response.status_code',
  durationMs: 'http.server.request.duration_ms',
  requestId: 'request.id',
  aborted: 'http.request.aborted'
} as const;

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
  const clientIp = getClientAddress(req);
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
