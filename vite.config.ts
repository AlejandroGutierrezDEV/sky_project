import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png', 'astros/*.jpg'],
      manifest: {
        name: 'SkyProject — Observatorio Personal',
        short_name: 'SkyProject',
        description: 'Mapa celeste interactivo, efemérides y meteorología astronómica offline-first.',
        theme_color: '#020617',
        background_color: '#020617',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.open-meteo\.com\/.*/i,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-astronomia',
              test: /[\\/]node_modules[\\/]astronomy-engine[\\/]/,
              priority: 25,
            },
            {
              name: 'vendor-ui',
              test: /[\\/]node_modules[\\/](lucide-react|@capacitor)/,
              priority: 20,
            },
            {
              name: 'catalogos-ssot',
              test: /[\\/]src[\\/]data[\\/]/,
              priority: 15,
            },
            {
              name: 'boveda-celeste',
              test: /[\\/]src[\\/](components[\\/](SkyMap|boveda[\\/])|utils[\\/]skyCanvasRenderer|utils[\\/]skyProjection)/,
              priority: 12,
            },
            {
              name: 'herramientas-observatorio',
              test: /[\\/]src[\\/]components[\\/](AstronomyGuide|SimuladorTelescopio|Compass3DModal|CuadernoObservacionModal|ContadorMeteorosModal|PlanificadorSesionModal|SesionGuiadaPanel|MaratonMessierPanel|star-chart[\\/])/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
})
