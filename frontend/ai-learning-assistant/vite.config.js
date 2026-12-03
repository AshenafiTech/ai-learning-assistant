import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const require = createRequire(import.meta.url)
const pdfjsDir = path.dirname(require.resolve('pdfjs-dist/package.json'))
const PDFJS_DATA_DIRS = ['cmaps', 'standard_fonts', 'wasm', 'iccs']
const PDFJS_TYPES = { '.wasm': 'application/wasm', '.js': 'text/javascript' }

/**
 * Data files PDF.js fetches only when a PDF needs them (character maps, the 14 standard
 * fonts, JPEG 2000/JBIG2 image decoders used by many scanned PDFs, colour profiles).
 * Served at /pdfjs/<dir>/<file> in dev and copied into the build at the same path.
 */
const pdfjsData = () => ({
  name: 'gobez-pdfjs-data',
  configureServer(server) {
    server.middlewares.use('/pdfjs', (req, res, next) => {
      const [dir, file, ...rest] = decodeURIComponent(req.url.split('?')[0]).split('/').filter(Boolean)
      const filePath = file && !rest.length && PDFJS_DATA_DIRS.includes(dir) ? path.join(pdfjsDir, dir, file) : null
      if (!filePath || file.includes('..') || !existsSync(filePath) || !statSync(filePath).isFile()) return next()
      res.setHeader('Content-Type', PDFJS_TYPES[path.extname(file)] || 'application/octet-stream')
      res.end(readFileSync(filePath))
    })
  },
  generateBundle() {
    for (const dir of PDFJS_DATA_DIRS) {
      for (const file of readdirSync(path.join(pdfjsDir, dir))) {
        this.emitFile({ type: 'asset', fileName: `pdfjs/${dir}/${file}`, source: readFileSync(path.join(pdfjsDir, dir, file)) })
      }
    }
  },
})

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: [
      // PDF.js "legacy" build (polyfilled): the modern build needs the very latest Chrome/Safari,
      // which many students' phones don't have. See react-pdf's README, "Legacy PDF.js builds".
      { find: /^pdfjs-dist$/, replacement: 'pdfjs-dist/legacy/build/pdf.mjs' },
      { find: /^pdfjs-dist\/web\/pdf_viewer\.mjs$/, replacement: 'pdfjs-dist/legacy/web/pdf_viewer.mjs' },
    ],
  },
  plugins: [
    react(),
    tailwindcss(),
    pdfjsData(),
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
              // Never keep an error page or an HTML page in place of a build file
              cacheableResponse: { statuses: [200] },
              plugins: [
                {
                  cacheWillUpdate: async ({ response }) =>
                    (response.headers.get('content-type') || '').includes('text/html') ? null : response,
                },
              ],
            },
          },
        ],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
