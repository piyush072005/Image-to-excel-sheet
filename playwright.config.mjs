import { defineConfig } from '@playwright/test'
export default defineConfig({
  testMatch: '**/*.spec.mjs',
  workers: 1,
  timeout: 150000,
  use: { baseURL: process.env.TABLECRAFT_URL || 'http://127.0.0.1:4187', channel: process.env.CI ? undefined : 'chrome' },
  webServer: process.env.TABLECRAFT_URL ? undefined : { command: 'npm run preview -- --host 127.0.0.1 --port 4187 --strictPort', port: 4187 },
})
