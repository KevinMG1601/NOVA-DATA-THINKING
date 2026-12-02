import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const senderId = process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '';
const manifest = {
  name: 'Carbones & Parrilla',
  short_name: 'Carbones',
  description: 'Cuadres de caja y bajas para Carbones y Parrilla.',
  lang: 'es',
  start_url: '/app',
  scope: '/',
  display: 'standalone' as const,
  background_color: '#f4f1ec',
  theme_color: '#1D1B20',
  gcm_sender_id: senderId,
  icons: [
    { src: '/logo-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/logo-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' as const },
  ],
};

export default defineConfig({
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version),
    'import.meta.env.VITE_APP_BUILD_TIME': JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'logo.png', 'logo-192.png', 'logo-512.png', 'loader-claro.svg', 'loader-oscuro.svg', 'theme-boot.js'],
      manifest: manifest as typeof manifest & Record<string, string>,
      workbox: {
        importScripts: ['/fcm-sw.js'],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
    globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) =>
              request.method === 'GET'
              && !url.pathname.includes('/evidence')
              && (url.pathname.startsWith('/api/')
                || (url.origin === 'https://api.nova.example.com' && url.pathname.startsWith('/api/'))),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'carbones-api',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 12 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'carbones-fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: process.env.DEV_API_PROXY || 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    modulePreload: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/firebase')) return 'firebase';
          if (id.includes('node_modules/@tanstack')) return 'query';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
