import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  // Photos are sent to a server action as base64 (up to 4MB file -> ~5.4MB); the default limit is 1MB.
  experimental: {
    serverActions: {
      bodySizeLimit: '8mb',
    },
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
