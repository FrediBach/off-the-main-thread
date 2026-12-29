import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4178'

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.pw.ts',
  workers: 1,
  use: { baseURL, viewport: { width: 1366, height: 768 } },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4178 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
})
