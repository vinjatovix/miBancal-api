import express, { type Request } from 'express';
import request from 'supertest';

import {
  getClientAddress,
  getClientIp
} from '../../../../src/shared/infrastructure/http/real-ip.js';

const CLIENT = '198.51.100.7';
const SHARED_CDN_NODE = '203.0.113.81';
const LOOPBACK = /^(::ffff:)?127\.0\.0\.1$/;

const resolvedAddress = async (
  headers: Record<string, string>
): Promise<unknown> => {
  const app = express();
  app.set('trust proxy', 1);
  app.get('/address', (req, res) => {
    res.json({ address: getClientAddress(req) });
  });
  const response = await request(app).get('/address').set(headers);

  return (response.body as { address?: unknown }).address;
};

const requestFrom = (address?: string): Request =>
  ({
    get: () => address,
    socket: {}
  }) as unknown as Request;

describe('getClientAddress', () => {
  it('should take the address the edge reports instead of the CDN node in front of it', async () => {
    await expect(
      resolvedAddress({
        'X-Real-IP': CLIENT,
        'X-Forwarded-For': `${CLIENT}, ${SHARED_CDN_NODE}`
      })
    ).resolves.toBe(CLIENT);
  });

  it('should take an IPv6 address the edge reports', async () => {
    await expect(resolvedAddress({ 'X-Real-IP': '2001:db8::1' })).resolves.toBe(
      '2001:db8::1'
    );
  });

  it.each(['', 'not-an-address', `${CLIENT}, ${SHARED_CDN_NODE}`])(
    'should fall back to the last forwarded address when the edge reports "%s"',
    async (reported) => {
      await expect(
        resolvedAddress({
          'X-Real-IP': reported,
          'X-Forwarded-For': `${CLIENT}, ${SHARED_CDN_NODE}`
        })
      ).resolves.toBe(SHARED_CDN_NODE);
    }
  );

  it('should fall back to the connection address when no proxy is in front', async () => {
    await expect(resolvedAddress({})).resolves.toMatch(LOOPBACK);
  });
});

describe('getClientIp', () => {
  it('should keep an IPv4 address as it is', () => {
    expect(getClientIp(requestFrom(CLIENT))).toBe(CLIENT);
  });

  it('should group IPv6 addresses by subnet', () => {
    expect(getClientIp(requestFrom('2001:db8::1'))).toBe('2001:db8::/56');
  });

  it('should return an empty string when no address is known', () => {
    expect(getClientIp(requestFrom())).toBe('');
  });
});
