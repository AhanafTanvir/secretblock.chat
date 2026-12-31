import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The dev badge would sit on top of the message input.
  devIndicators: false,
  // Lets phones on the LAN load the dev server (development only).
  allowedDevOrigins: (process.env.ALLOWED_DEV_ORIGINS ?? '').split(',').filter(Boolean),
  // The monorepo root holds node_modules and the lockfile.
  turbopack: { root: path.join(__dirname, '..') },
};

export default nextConfig;
