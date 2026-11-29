import { defineConfig } from 'vitest/config'
import { publicEntries, publicMetadata } from './site/public-pages'

export default defineConfig({
  base: './',
  appType: 'mpa',
  plugins: [publicMetadata()],
  build: { rollupOptions: { input: publicEntries } },
  test: { include: ['tests/*.test.ts'] },
})
