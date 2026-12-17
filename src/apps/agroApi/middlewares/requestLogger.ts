import type { NextFunction, Request, Response } from 'express';

import type { AppLogger } from '../../../Contexts/shared/plugins/logger.plugin.js';
import { requestLogFields, stripQueryAndFragment } from './helpers/index.js';

export const REQUEST_COMPLETED = 'Request completed';
export const REQUEST_ABORTED = 'Request aborted';

const REQUEST_ATTRIBUTE_NAMES = {
  statusCode: 'http.response.status_code',
  durationMs: 'http.server.request.duration_ms',
  aborted: 'http.request.aborted',
  userAgent: 'user_agent.original',
  origin: 'origin',
  referer: 'referer',
  cloudflareWorker: 'cloudflare.worker'
} as const;

const roundToHundredths = (value: number): number =>
  Math.round(value * 100) / 100;

const optionalField = (
  name: string,
  value: string | undefined
): Record<string, string> => (value ? { [name]: value } : {});

const requestEntryFields = (
  req: Request,
  res: Response,
  elapsedMs: number,
  aborted: boolean
): Record<string, unknown> => {
  const referer = req.get('referer');

  return {
    ...requestLogFields(req),
    [REQUEST_ATTRIBUTE_NAMES.statusCode]: res.statusCode,
    [REQUEST_ATTRIBUTE_NAMES.durationMs]: roundToHundredths(elapsedMs),
    [REQUEST_ATTRIBUTE_NAMES.aborted]: aborted,
    ...optionalField(REQUEST_ATTRIBUTE_NAMES.userAgent, req.get('user-agent')),
    ...optionalField(REQUEST_ATTRIBUTE_NAMES.origin, req.get('origin')),
    ...optionalField(
      REQUEST_ATTRIBUTE_NAMES.referer,
      referer && stripQueryAndFragment(referer)
    ),
    // Cloudflare names the zone whose Worker sent the request; anyone who
    // reaches the origin directly can forge it, so it only guides a report.
    ...optionalField(
      REQUEST_ATTRIBUTE_NAMES.cloudflareWorker,
      req.get('cf-worker')
    )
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
      const fields = requestEntryFields(req, res, elapsedMs, aborted);

      if (aborted) {
        logger.warn(REQUEST_ABORTED, undefined, fields);
        return;
      }

      logger.info(REQUEST_COMPLETED, fields);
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
