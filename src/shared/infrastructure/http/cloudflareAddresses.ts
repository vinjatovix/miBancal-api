import { BlockList, isIPv4, isIPv6 } from 'node:net';

// Kept exactly as published at https://www.cloudflare.com/ips-v4 and
// https://www.cloudflare.com/ips-v6 (checked 2026-12-16), so a refresh is a
// plain paste of both lists.
const CLOUDFLARE_RANGES = `
173.245.48.0/20
103.21.244.0/22
103.22.200.0/22
103.31.4.0/22
141.101.64.0/18
108.162.192.0/18
190.93.240.0/20
188.114.96.0/20
197.234.240.0/22
198.41.128.0/17
162.158.0.0/15
104.16.0.0/13
104.24.0.0/14
172.64.0.0/13
131.0.72.0/22
2400:cb00::/32
2606:4700::/32
2803:f800::/32
2405:b500::/32
2405:8100::/32
2a06:98c0::/29
2c0f:f248::/32
`;

const addressFamily = (address: string): 'ipv4' | 'ipv6' | undefined => {
  if (isIPv4(address)) return 'ipv4';
  if (isIPv6(address)) return 'ipv6';
  return undefined;
};

const buildCloudflareBlockList = (): BlockList => {
  const blockList = new BlockList();

  for (const range of CLOUDFLARE_RANGES.trim().split(/\s+/)) {
    const [network = '', prefixLength = ''] = range.split('/');
    blockList.addSubnet(
      network,
      Number(prefixLength),
      addressFamily(network) ?? 'ipv4'
    );
  }

  return blockList;
};

const cloudflareBlockList = buildCloudflareBlockList();

// BlockList matches an IPv4-mapped IPv6 address (`::ffff:104.22.1.1`) against
// the IPv4 ranges itself, which a dual-stack socket reports.
export const isCloudflareAddress = (address: string): boolean => {
  const family = addressFamily(address);

  return family !== undefined && cloudflareBlockList.check(address, family);
};
