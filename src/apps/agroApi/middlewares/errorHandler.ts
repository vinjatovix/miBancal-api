import type { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';

import { DomainException } from '../../../Contexts/shared/domain/errors/index.js';
import type { AppLogger } from '../../../Contexts/shared/plugins/logger.plugin.js';
import { HttpError } from '../../../shared/errors/index.js';
import type { ApiErrorResponse } from '../shared/interfaces/ApiErrorResponse.js';
import { domainExceptionMapper, requestLogFields } from './helpers/index.js';

type ErrorHandlerDeps = {
  logger: AppLogger;
};

const isBodyOverSizeLimit = (err: Error): boolean =>
  'type' in err && err.type === 'entity.too.large';

const UNEXPECTED_ERROR = 'Unexpected error at error handler';

const handleHttpError = (
  err: HttpError,
  req: Request,
  res: Response,
  logger: AppLogger
): void => {
  // 5xx HttpErrors are programming errors: log them and never expose their
  // internal message to the client.
  if (err.statusCode >= httpStatus.INTERNAL_SERVER_ERROR) {
    logger.error(UNEXPECTED_ERROR, err, requestLogFields(req));

    res.status(err.statusCode).json({
      message: 'Internal server error'
    } satisfies ApiErrorResponse);
    return;
  }

  res.status(err.statusCode).json({
    message: err.message,
    ...(err.errors && { errors: err.errors })
  } satisfies ApiErrorResponse);
};

export const errorHandler =
  ({ logger }: ErrorHandlerDeps) =>
  (err: Error, req: Request, res: Response, _next: NextFunction): void => {
    if (err instanceof HttpError) {
      handleHttpError(err, req, res, logger);
      return;
    }

    if (err instanceof DomainException) {
      const domainStatusCode = domainExceptionMapper(err);

      if (domainStatusCode !== undefined) {
        res.status(domainStatusCode).json({
          message: err.message,
          ...(err.errors && { errors: err.errors })
        } satisfies ApiErrorResponse);
        return;
      }
    }

    if (err instanceof URIError) {
      res.status(httpStatus.BAD_REQUEST).json({
        message: 'Validation error',
        errors: {
          id: 'Invalid URL encoding in request path'
        }
      } satisfies ApiErrorResponse);
      return;
    }

    if (err instanceof SyntaxError && 'body' in err) {
      res.status(httpStatus.BAD_REQUEST).json({
        message: err.message || 'Validation error',
        errors: {
          body: 'Invalid JSON in request body'
        }
      } satisfies ApiErrorResponse);
      return;
    }

    if (isBodyOverSizeLimit(err)) {
      res.status(httpStatus.REQUEST_ENTITY_TOO_LARGE).json({
        message: 'Request body too large',
        errors: {
          body: 'Exceeds the request body size limit'
        }
      } satisfies ApiErrorResponse);
      return;
    }

    logger.error(UNEXPECTED_ERROR, err, requestLogFields(req));

    res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
      message: 'Internal server error'
    });
  };
