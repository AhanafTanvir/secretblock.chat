import dotenv from 'dotenv';

export interface AppConfig {
  port: number;
  clientOrigins: string[];
  tagMatchTimeoutMs: number;
  maxMessagesPerSecond: number;
  reportThreshold: number;
  ipReportThreshold: number;
  blockDurationMs: number;
  trustProxyHops: number;
  /** Firebase service account key, raw JSON or base64. Empty: guests only. */
  firebaseServiceAccount: string;
}

function intFromEnv(name: string, fallback: number, min: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} must be an integer >= ${min}, received "${raw}"`);
  }
  return value;
}

export function loadConfig(): AppConfig {
  dotenv.config({ quiet: true });
  return {
    port: intFromEnv('PORT', 4000, 0),
    clientOrigins: (process.env.CLIENT_URL || 'http://localhost:3000')
      .split(',')
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter(Boolean),
    tagMatchTimeoutMs: intFromEnv('TAG_MATCH_TIMEOUT_MS', 3000, 0),
    maxMessagesPerSecond: intFromEnv('MAX_MESSAGES_PER_SECOND', 2, 1),
    reportThreshold: intFromEnv('REPORT_THRESHOLD', 3, 1),
    ipReportThreshold: intFromEnv('IP_REPORT_THRESHOLD', 10, 0),
    blockDurationMs: intFromEnv('BLOCK_DURATION_HOURS', 24, 1) * 60 * 60 * 1000,
    trustProxyHops: intFromEnv('TRUST_PROXY_HOPS', 0, 0),
    firebaseServiceAccount: process.env.FIREBASE_SERVICE_ACCOUNT?.trim() ?? '',
  };
}
