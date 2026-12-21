import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4351';
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.mjs',
  outputDir: '.next/application-tests',
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL, browserName: 'chromium', reducedMotion: 'reduce', screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node tests/e2e-server.mjs',
    url: baseURL + '/apply',
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
    timeout: 90_000,
  },
});
