import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium', channel: process.env.MELODOCK_BROWSER_CHANNEL },
    },
    {
      name: 'firefox',
      testMatch: [
        'audio.spec.ts',
        'compatibility.spec.ts',
        'backup.spec.ts',
        'storage.spec.ts',
        'loop.spec.ts',
        'effects-audio.spec.ts',
        'effects.spec.ts',
        'regions-audio.spec.ts',
        'regions.spec.ts',
        'markers.spec.ts',
        'instruments.spec.ts',
        'midi-recording.spec.ts',
        'midi-input.spec.ts',
        'midi-files.spec.ts',
        'drums.spec.ts',
        'drum-grooves.spec.ts',
        'sampler.spec.ts',
      ],
      use: { browserName: 'firefox', launchOptions: { args: [] } },
    },
    {
      name: 'webkit',
      testMatch: [
        'audio.spec.ts',
        'compatibility.spec.ts',
        'backup.spec.ts',
        'storage.spec.ts',
        'loop.spec.ts',
        'effects-audio.spec.ts',
        'effects.spec.ts',
        'regions-audio.spec.ts',
        'regions.spec.ts',
        'markers.spec.ts',
        'instruments.spec.ts',
        'midi-recording.spec.ts',
        'midi-input.spec.ts',
        'midi-files.spec.ts',
        'drums.spec.ts',
        'drum-grooves.spec.ts',
        'sampler.spec.ts',
      ],
      use: { browserName: 'webkit', launchOptions: { args: [] } },
    },
  ],
  webServer: [
    {
      command: 'pnpm dev --host 127.0.0.1 --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm preview --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174',
      reuseExistingServer: !process.env.CI,
    },
  ],
})
