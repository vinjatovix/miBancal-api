import type { NextFunction, Request, Response } from 'express';

import type { AppLogger } from '../../../Contexts/shared/plugins/logger.plugin.js';
import { API_PREFIXES } from '../routes/shared/index.js';
import {
  clientHeaderFields,
  getRouteTemplate,
  optionalField,
  requestLogFields,
  stripQueryAndFragment
} from './helpers/index.js';

export const REQUEST_COMPLETED = 'Request completed';
export const REQUEST_ABORTED = 'Request aborted';

const REQUEST_ATTRIBUTE_NAMES = {
  statusCode: 'http.response.status_code',
  durationMs: 'http.server.request.duration_ms',
  aborted: 'http.request.aborted',
  origin: 'origin',
  referer: 'referer'
} as const;

const roundToHundredths = (value: number): number =>
  Math.round(value * 100) / 100;

const isPassedHealthCheck = (req: Request, res: Response): boolean =>
  getRouteTemplate(req) === API_PREFIXES.health && res.statusCode < 400;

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
    ...clientHeaderFields(req),
    ...optionalField(REQUEST_ATTRIBUTE_NAMES.origin, req.get('origin')),
    ...optionalField(
      REQUEST_ATTRIBUTE_NAMES.referer,
      referer && stripQueryAndFragment(referer)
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
      if (isPassedHealthCheck(req, res)) {
        return;
      }

      logRequest(false);
    });

    res.once('close', () => {
      if (!res.writableEnded) {
        logRequest(true);
      }
    });

    next();
  };
