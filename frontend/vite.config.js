import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Hostelar', short_name: 'Hostelar', lang: 'es-AR',
        description: 'Gestión de hoteles y hostels: habitaciones, camas, servicios, membresías y API.',
        theme_color: '#6366f1', background_color: '#0b0b14', display: 'standalone', start_url: '/app',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        globIgnores: ['**/escena-*.js'],   // la escena 3D es solo de la landing: no se guarda en el equipo de quien usa la app
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          // La reserva del huésped cambia y tiene datos suyos: siempre de la red
          { urlPattern: ({ url }) => url.pathname.startsWith('/api/directory') && !/\/(estadia|checkin|availability|ical|mp)\//.test(url.pathname), handler: 'NetworkFirst',
            options: { cacheName: 'directorio', networkTimeoutSeconds: 4 } },
          { urlPattern: ({ url }) => url.origin.includes('fonts.g'), handler: 'StaleWhileRevalidate', options: { cacheName: 'fonts' } },
        ],
      },
    }),
  ],
  server: { port: 5173, proxy: { '/api': 'http://localhost:8000', '/media': 'http://localhost:8000' } },
})
