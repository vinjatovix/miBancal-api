export const SECURITY_HEADERS = [
  'x-dns-prefetch-control',
  'x-xss-protection',
  'x-content-type-options',
  'x-frame-options',
  'strict-transport-security'
] as const;

export const securityHeadersOf = (
  headers: Record<string, unknown>
): Record<string, unknown> =>
  Object.fromEntries(SECURITY_HEADERS.map((name) => [name, headers[name]]));
