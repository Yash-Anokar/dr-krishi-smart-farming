import { type MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Dr. Krushi',
    short_name: 'Dr. Krushi',
    description: 'AI-powered plant health diagnosis for farmers.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F0FAF0',
    theme_color: '#6AB04C',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
