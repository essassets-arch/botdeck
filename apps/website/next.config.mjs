/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  transpilePackages: ['@botdeck/ui', '@botdeck/shared-types', '@botdeck/validation'],
  poweredByHeader: false,
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/',
          destination: '/home-v2.html',
        },
      ],
    };
  },
};

export default nextConfig;
