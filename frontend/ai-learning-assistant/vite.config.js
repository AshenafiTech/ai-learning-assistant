import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Installable app (Add to Home Screen) with an offline-capable app shell
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Gobez — study smart',
        short_name: 'Gobez',
        description: 'AI chat, flashcards, quizzes and ready-made topics from your own study material. In English and Amharic.',
        lang: 'en',
        start_url: '/dashboard',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        theme_color: '#6d3df0',
        background_color: '#f6f6f9',
        categories: ['education', 'productivity'],
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache only the app shell (small download on mobile data); everything else is
        // cached the first time it is used. API calls are never cached (they carry the user's token).
        globPatterns: ['index.html', 'assets/index-*.{js,css}', 'favicon.svg', 'pwa-192.png'],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            // Hashed build files (page chunks, fonts) never change, so cache-first is safe
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'gobez-assets',
              expiration: { maxEntries: 250, maxAgeSeconds: 60 * 24 * 60 * 60 },
            },
          },
        ],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
