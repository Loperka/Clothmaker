import { defineConfig } from 'electron-vite'
import { resolve } from 'node:path'
export default defineConfig({
  main: { build: { rollupOptions: { input: { index: resolve('desktop/main.ts') } } } },
  preload: { build: { rollupOptions: { input: { index: resolve('desktop/preload.ts') } } } },
  renderer: {
    plugins: [
      {
        name: 'desktop-csp',
        transformIndexHtml(html) {
          return html.replace("script-src 'self' 'unsafe-inline'", "script-src 'self'")
        },
      },
    ],
    root: '.',
    base: './',
    build: { rollupOptions: { input: resolve('index.html') } },
  },
})
