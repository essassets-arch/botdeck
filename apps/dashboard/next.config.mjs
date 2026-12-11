/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  basePath: '/dashboard',
  assetPrefix: process.env.NODE_ENV === 'production' ? '/dashboard-assets' : undefined,
  transpilePackages: ['@botdeck/ui', '@botdeck/shared-types', '@botdeck/validation'],
  poweredByHeader: false,
};

export default nextConfig;
