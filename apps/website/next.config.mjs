/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  transpilePackages: ['@botdeck/ui', '@botdeck/shared-types', '@botdeck/validation'],
  poweredByHeader: false,
};

export default nextConfig;
