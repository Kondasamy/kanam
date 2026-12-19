import type { APIRoute } from 'astro';
import site from '../../site.config';

export const GET: APIRoute = () =>
  Response.json({
    name: site.brand,
    short_name: site.brand,
    description: site.description,
    start_url: '/',
    display: 'standalone',
    background_color: '#0e0d0b',
    theme_color: '#0e0d0b',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  });
