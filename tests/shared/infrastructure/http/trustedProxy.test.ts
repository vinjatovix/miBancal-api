import express from 'express';
import request from 'supertest';

import { isTrustedProxy } from '../../../../src/shared/infrastructure/http/trustedProxy.js';

const CLIENT = '198.51.100.7';
const FORGED_BY_CLIENT = '203.0.113.9';
// eslint-disable-next-line sonarjs/no-hardcoded-ip -- test fixture: a real Cloudflare edge address seen in the request logs
const CLOUDFLARE_EDGE = '104.22.191.85';
// eslint-disable-next-line sonarjs/no-hardcoded-ip -- test fixture: an address inside Cloudflare's published IPv6 ranges
const CLOUDFLARE_IPV6_EDGE = '2606:4700::6810:1';

const buildApp = (): express.Express => {
  const app = express();
  app.set('trust proxy', isTrustedProxy);
  app.get('/ip', (req, res) => {
    res.json({ ip: req.ip });
  });
  return app;
};

const resolvedIp = async (forwardedFor: string): Promise<unknown> => {
  const response = await request(buildApp())
    .get('/ip')
    .set('X-Forwarded-For', forwardedFor);
  return (response.body as { ip?: unknown }).ip;
};

describe('trusted proxy resolution of the client address', () => {
  it('should resolve the client behind the Cloudflare edge', async () => {
    await expect(resolvedIp(`${CLIENT}, ${CLOUDFLARE_EDGE}`)).resolves.toBe(
      CLIENT
    );
  });

  it('should ignore an address the client wrote when Cloudflare is in front', async () => {
    await expect(
      resolvedIp(`${FORGED_BY_CLIENT}, ${CLIENT}, ${CLOUDFLARE_EDGE}`)
    ).resolves.toBe(CLIENT);
  });

  it('should resolve the client when the Cloudflare proxy is switched off', async () => {
    await expect(resolvedIp(CLIENT)).resolves.toBe(CLIENT);
  });

  it('should ignore an address the client wrote when the Cloudflare proxy is switched off', async () => {
    await expect(resolvedIp(`${FORGED_BY_CLIENT}, ${CLIENT}`)).resolves.toBe(
      CLIENT
    );
  });

  it('should ignore a Cloudflare address the client wrote when the Cloudflare proxy is switched off', async () => {
    await expect(
      resolvedIp(`${FORGED_BY_CLIENT}, ${CLOUDFLARE_EDGE}, ${CLIENT}`)
    ).resolves.toBe(CLIENT);
  });

  it('should resolve the client behind an IPv6 Cloudflare edge', async () => {
    await expect(
      resolvedIp(`${CLIENT}, ${CLOUDFLARE_IPV6_EDGE}`)
    ).resolves.toBe(CLIENT);
  });
});
