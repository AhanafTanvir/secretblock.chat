import type { IncomingHttpHeaders } from 'node:http';

/**
 * Resolves the caller's IP. X-Forwarded-For is only read when the deployment
 * declares its proxies, and is read from the right because anything further
 * left can be forged by the client.
 */
export function resolveClientIp(
  headers: IncomingHttpHeaders,
  remoteAddress: string,
  trustProxyHops: number,
): string {
  let ip = remoteAddress;
  if (trustProxyHops > 0) {
    const chain = String(headers['x-forwarded-for'] ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    ip = chain[Math.max(0, chain.length - trustProxyHops)] ?? remoteAddress;
  }
  return ip.replace(/^::ffff:/, '');
}
