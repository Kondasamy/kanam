import { defineConfig, devices } from '@playwright/test';

const port = process.env.E2E_PORT ?? '4398';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: process.env.CI ? 60_000 : 30_000,
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `pnpm build && pnpm preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
