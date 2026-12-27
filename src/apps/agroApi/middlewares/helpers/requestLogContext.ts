import type { Request } from 'express';

import { getClientAddress } from '../../../../shared/infrastructure/http/real-ip.js';

// Never starts with `/`, so it cannot clash with a route template.
const UNMATCHED_ROUTE = 'unmatched';

const QUERY_OR_FRAGMENT = /[?#]/;

const CLIENT_HEADER_NAMES = {
  userAgent: 'user_agent.original',
  cloudflareWorker: 'cloudflare.worker'
} as const;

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
export const stripQueryAndFragment = (url: string): string =>
  url.split(QUERY_OR_FRAGMENT, 1)[0] ?? '';

/**
 * Fields that place a log entry written while handling a request, shared with
 * the request log so both can be filtered the same way.
 */
export const requestLogFields = (req: Request): Record<string, string> => {
  const requestId = req.get('x-request-id');

  return {
    'http.request.method': req.method,
    'http.route': getRouteTemplate(req),
    'url.path': stripQueryAndFragment(req.originalUrl),
    'client.address': getClientAddress(req) ?? 'unknown',
    ...(requestId ? { 'request.id': requestId } : {})
  };
};

export const optionalField = (
  name: string,
  value: string | undefined
): Record<string, string> => (value ? { [name]: value } : {});

export const clientHeaderFields = (req: Request): Record<string, string> => ({
  ...optionalField(CLIENT_HEADER_NAMES.userAgent, req.get('user-agent')),
  // Cloudflare names the zone whose Worker sent the request; anyone who
  // reaches the origin directly can forge it, so it only guides a report.
  ...optionalField(CLIENT_HEADER_NAMES.cloudflareWorker, req.get('cf-worker'))
});
