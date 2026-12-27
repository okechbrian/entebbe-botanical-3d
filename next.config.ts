import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['three'],
  outputFileTracingRoot: process.cwd(),
  async redirects() {
    return [
      {
        source: '/expedition',
        destination: '/story',
        permanent: true,
      },
      {
        source: '/expedition/3d',
        destination: '/story',
        permanent: true,
      },
      {
        source: '/welcome',
        destination: '/guide',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
