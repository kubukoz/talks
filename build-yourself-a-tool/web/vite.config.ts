import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    {
      // The frontend's thin backend (src/bff/server.ts), served by the dev server itself.
      // Loaded per request through Vite, so edits to it apply without a restart.
      name: 'bff',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith('/bff/')) return next()
          try {
            const { handleBffRequest } = (await server.ssrLoadModule('/src/bff/server.ts')) as typeof import('./src/bff/server')
            await handleBffRequest(req, res)
          } catch (e) {
            next(e)
          }
        })
      },
    },
  ],
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
})
