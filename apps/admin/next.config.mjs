/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  basePath: '/admin',
  assetPrefix: process.env.NODE_ENV === 'production' ? '/admin-assets' : undefined,
  transpilePackages: ['@botdeck/ui', '@botdeck/shared-types', '@botdeck/validation'],
  poweredByHeader: false,
};

export default nextConfig;
