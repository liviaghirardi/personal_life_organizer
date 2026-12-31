/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: '/',
        name: 'LUNÉ · Organizador pessoal',
        short_name: 'LUNÉ',
        description: 'No seu tempo, do seu jeito.',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FAF8FA',
        theme_color: '#FAF8FA',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/\.well-known\//],
        // Recebe as notificações (public/push-sw.js).
        importScripts: ['push-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Letras raras, leitor de PDF e arquivos da marca: baixados só se forem usados.
        globIgnores: ['**/*latin-ext*', '**/leitor-pdf-*', 'brand/**'],
      },
    }),
  ],
  resolve: {
    alias: {
      // O app não usa tempo real: fica fora do pacote.
      '@supabase/realtime-js': fileURLToPath(new URL('./src/lib/noRealtime.ts', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Muda pouco: continua no cache do aparelho de uma versão para a outra.
            {
              name: 'bibliotecas',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|@tanstack|@supabase)[\\/]/,
            },
            { name: 'leitor-pdf', test: /node_modules[\\/]pdfjs-dist[\\/].*pdf\.mjs/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    env: {
      VITE_SUPABASE_URL: 'http://localhost:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    },
  },
})
