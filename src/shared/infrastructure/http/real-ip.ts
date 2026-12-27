import { isIP } from 'node:net';
import type { Request } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';

// Railway's edge overwrites X-Real-IP with the client's address, so a client
// cannot forge it. The last X-Forwarded-For entry, which `req.ip` resolves to,
// can be a CDN node shared by many clients.
const CLIENT_ADDRESS_HEADER = 'x-real-ip';

const addressFromEdge = (req: Request): string | undefined => {
  const address = req.get(CLIENT_ADDRESS_HEADER);

  return address !== undefined && isIP(address) !== 0 ? address : undefined;
};

export const getClientAddress = (req: Request): string | undefined =>
  addressFromEdge(req) ?? req.ip ?? req.socket.remoteAddress;

/** Groups IPv6 addresses by subnet, so one client cannot rotate through its own. */
export const getClientIp = (req: Request): string =>
  ipKeyGenerator(getClientAddress(req) ?? '');
