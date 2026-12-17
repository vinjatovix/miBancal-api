import { isCloudflareAddress } from './cloudflareAddresses.js';

// The socket peer is always the hosting platform's proxy; past it only
// Cloudflare's edge is believed. A fixed hop count breaks whenever the
// Cloudflare proxy is switched off (as during LaLiga blocks in Spain): the
// count then reaches into X-Forwarded-For entries the client wrote itself.
export const isTrustedProxy = (address: string, hopIndex: number): boolean =>
  hopIndex === 0 || isCloudflareAddress(address);
