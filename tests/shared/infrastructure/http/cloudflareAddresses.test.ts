import { isCloudflareAddress } from '../../../../src/shared/infrastructure/http/cloudflareAddresses.js';

// eslint-disable-next-line sonarjs/no-hardcoded-ip -- test fixture: a real Cloudflare edge address seen in the request logs
const CLOUDFLARE_IPV4 = '104.22.191.85';
// eslint-disable-next-line sonarjs/no-hardcoded-ip -- test fixture: an address inside Cloudflare's published IPv6 ranges
const CLOUDFLARE_IPV6 = '2606:4700::6810:1';
// eslint-disable-next-line sonarjs/no-hardcoded-ip -- test fixture: an address inside Cloudflare's published 162.158.0.0/15 range
const CLOUDFLARE_IPV4_162 = '162.158.88.10';
// eslint-disable-next-line sonarjs/no-hardcoded-ip -- test fixture: an address inside Cloudflare's published 172.64.0.0/13 range
const CLOUDFLARE_IPV4_172 = '172.70.34.12';
const CLOUDFLARE_IPV4_MAPPED = `::ffff:${CLOUDFLARE_IPV4}`;
// eslint-disable-next-line sonarjs/no-hardcoded-ip -- test fixture: a Cloudflare WARP egress address, just past the published 104.24.0.0/14 range
const WARP_EGRESS_IPV4 = '104.28.42.7';
const DOCUMENTATION_IPV4 = '198.51.100.7';
const DOCUMENTATION_IPV6 = '2001:db8::1';

describe('isCloudflareAddress', () => {
  it.each([
    CLOUDFLARE_IPV4,
    CLOUDFLARE_IPV4_162,
    CLOUDFLARE_IPV4_172,
    CLOUDFLARE_IPV6,
    CLOUDFLARE_IPV4_MAPPED
  ])('should recognise %s as a Cloudflare address', (address) => {
    expect(isCloudflareAddress(address)).toBe(true);
  });

  it('should not take a WARP egress address for a Cloudflare edge address', () => {
    expect(isCloudflareAddress(WARP_EGRESS_IPV4)).toBe(false);
  });

  it.each([
    DOCUMENTATION_IPV4,
    DOCUMENTATION_IPV6,
    `::ffff:${DOCUMENTATION_IPV4}`
  ])('should not take %s for a Cloudflare address', (address) => {
    expect(isCloudflareAddress(address)).toBe(false);
  });

  it.each(['unknown', '', 'not-an-ip/13'])(
    'should not take the malformed value "%s" for a Cloudflare address',
    (value) => {
      expect(isCloudflareAddress(value)).toBe(false);
    }
  );
});
