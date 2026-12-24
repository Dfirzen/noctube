import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Content-Security-Policy for the packaged app only: in dev, Vite's
// React-refresh preamble is an inline script and would be blocked.
// Thumbnails come from YouTube's image CDN; fonts from Google Fonts.
const cspPlugin = {
  name: 'noctube-csp',
  apply: 'build',
  transformIndexHtml() {
    return [{
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' https://fonts.gstatic.com",
          "img-src 'self' data: https:",
          "connect-src 'self'",
          "object-src 'none'",
          "base-uri 'self'",
        ].join('; '),
      },
      injectTo: 'head-prepend',
    }]
  },
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), cspPlugin],
  base: './',
  optimizeDeps: {
    // Only the app entry: without this Vite also scans stray HTML
    // files left in dist-electron/ and backend/build/.
    entries: ['index.html'],
  },
  server: {
    port: 5173,
    strictPort: true
  }
})
