import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  build: { rollupOptions: { input: { home: 'index.html', studio: 'studio/index.html' } } },
  test: { include: ['tests/*.test.ts'] },
})
