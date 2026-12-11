import type { Request } from 'express';

const REDACTED_VALUE = '[REDACTED]';
const SENSITIVE_QUERY_PARAMS = new Set(['token']);

// Never starts with `/`, so it cannot clash with a route template.
const UNMATCHED_ROUTE = 'unmatched';

// Express resolves `req.ip` through the trusted proxy hops only; the raw
// X-Forwarded-For header is whatever the client chose to send.
export const getClientAddress = (req: Request): string =>
  req.ip ?? req.socket.remoteAddress ?? 'unknown';

const getRegisteredRoutePath = (req: Request): string | undefined => {
  const routePath: unknown = (req.route as { path?: unknown } | undefined)
    ?.path;

  return typeof routePath === 'string' ? routePath : undefined;
};

export const getRouteTemplate = (req: Request): string => {
  const routePath = getRegisteredRoutePath(req);

  return routePath === undefined
    ? UNMATCHED_ROUTE
    : `${req.baseUrl}${routePath}`;
};

// `req.path` is relative to the router that is running when the response
// ends; the original URL always holds the whole path the client asked for.
const getRequestedPath = (req: Request): string => {
  const queryIndex = req.originalUrl.indexOf('?');

  return queryIndex === -1
    ? req.originalUrl
    : req.originalUrl.slice(0, queryIndex);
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

export const getLoggableUrl = (req: Request): string =>
  `${getRequestedPath(req)}${getSanitizedQueryString(req)}`;

/**
 * Fields that place a log entry written while handling a request, named as
 * the request log's attributes so both can be filtered the same way.
 */
export const requestLogFields = (req: Request): Record<string, string> => {
  const requestId = req.get('x-request-id');

  return {
    'http.request.method': req.method,
    'http.route': getRouteTemplate(req),
    'url.path': getRequestedPath(req),
    'client.address': getClientAddress(req),
    ...(requestId ? { 'request.id': requestId } : {})
  };
};
