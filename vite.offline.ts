import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
export default defineConfig({
  base: './',
  plugins: [
    viteSingleFile(),
    {
      name: 'include-third-party-notices',
      transformIndexHtml(html) {
        const notices = readFileSync('THIRD-PARTY-NOTICES.txt', 'utf8')
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
        return html.replace(
          '</body>',
          () => `<template id="third-party-notices">${notices}</template></body>`,
        )
      },
    },
  ],
  build: { outDir: 'offline' },
})
