import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import helmet from 'helmet';

import { globalLimiter } from './middlewares/rateLimiters.js';

export type RequestIntakeOptions = {
  allowedOrigins: string;
  jsonBodyLimit: string | number;
  formBodyLimit: string | number;
  limiter?: RequestHandler;
};

const buildCorsOptions = (allowedOriginsConfig: string): cors.CorsOptions => {
  const allowedOrigins = allowedOriginsConfig
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    origin: allowedOrigins,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE'],
    // `allowedHeaders` stays unset so requested headers (incl. If-Match) are reflected.
    exposedHeaders: ['ETag', 'Content-Disposition'],
    credentials: true
  };
};

const mountSecurityHeaders = (app: Express): void => {
  app.use(helmet.dnsPrefetchControl());
  app.use(helmet.xssFilter());
  app.use(helmet.noSniff());
  app.use(helmet.frameguard({ action: 'deny' }));
  app.use(helmet.hsts());
};

export const mountRequestIntake = (
  app: Express,
  {
    allowedOrigins,
    jsonBodyLimit,
    formBodyLimit,
    limiter = globalLimiter
  }: RequestIntakeOptions
): void => {
  app.disable('x-powered-by');
  app.use(cors(buildCorsOptions(allowedOrigins)));
  mountSecurityHeaders(app);
  app.use(limiter);
  app.use(express.json({ limit: jsonBodyLimit }));
  app.use(express.urlencoded({ extended: true, limit: formBodyLimit }));
};
