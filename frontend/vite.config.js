import { fileURLToPath, pathToFileURL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const backend = process.env.API_TARGET || 'http://127.0.0.1:3000'
const media = process.env.MEDIA_TARGET || 'http://127.0.0.1:8888'

// Built app only: the how-to steps of 5,538 exercises are 60 % of the catalogue and only a detail sheet reads them. The catalogue ships without them and
// src/instr/en.js carries them in its own file. The source files stay whole: the scripts, the tests and the dev server read them as they are.
const exerciseSteps = () => {
  const list = async file => (await import(pathToFileURL(file))).EXDB
  const json = value => `JSON.parse(${JSON.stringify(JSON.stringify(value))})`
  const data = fileURLToPath(new URL('./src/lib/exercises-data.js', import.meta.url))
  const steps = fileURLToPath(new URL('./src/instr/en.js', import.meta.url))
  const same = (id, file) => id.split('?')[0].replaceAll('\\', '/') === file.replaceAll('\\', '/')
  return {
    name: 'exercise-steps', apply: 'build', enforce: 'pre',
    async load(id) {
      if (same(id, data)) return `export const EXDB = ${json((await list(data)).map(({ st, ...e }) => e))}`
      if (same(id, steps)) return `export default ${json(Object.fromEntries((await list(data)).map(e => [e.id, e.st])))}`
    },
  }
}

// The Spanish texts and exercise names, needed before the first paint by nearly everybody, travel with the app instead of after it has started.
const preloadSpanish = () => ({
  name: 'preload-spanish', apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html, { bundle }) => Object.values(bundle || {})
      .filter(c => c.type === 'chunk' && c.moduleIds.some(id => /\/src\/(locales|names)\/es(-upstream)?\.js$/.test(id.replaceAll('\\', '/'))))
      .map(c => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: (process.env.VITE_MOBILE || process.env.VITE_DEMO ? './' : '/') + c.fileName }, injectTo: 'head' })),
  },
})

export default defineConfig({
  plugins: [exerciseSteps(), preloadSpanish(), react()],
  // Capacitor and the static GitHub Pages demo load from a file/subpath and need relative
  // assets. The hosted web app is rooted at /; an absolute base keeps reloads/deep links from
  // resolving assets relative to an incidental URL path.
  base: process.env.VITE_MOBILE || process.env.VITE_DEMO ? './' : '/',
  server: {
    proxy: {
      '/api': { target: backend, changeOrigin: true },
      '/img': { target: media, changeOrigin: true },
      '/gif': { target: media, changeOrigin: true }
    }
  },
  build: { chunkSizeWarningLimit: 1500 },
  // The first test of a screen file loads most of the app inside its own time budget; Vitest's 5 s default
  // failed that on a busy PC although every assertion passed.
  test: { testTimeout: 20000 }
})
