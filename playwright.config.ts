import { defineConfig, devices } from '@playwright/test';

// Uses the Chrome already on the computer. Set BASE_URL to test a site that is already running.
const baseURL = process.env.BASE_URL ?? 'http://localhost:3100';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  globalTimeout: 180_000,
  expect: { timeout: 4_000 },
  reporter: 'list',
  use: { baseURL, channel: 'chrome', timezoneId: 'Asia/Manila', locale: 'en-PH', actionTimeout: 4_000, contextOptions: { reducedMotion: 'reduce' }, screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1280, height: 820 } }, grepInvert: /@phone/ },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' }, grepInvert: /@desktop/ },
  ],
  webServer: process.env.BASE_URL ? undefined : { command: 'npm run start -- -p 3100', url: baseURL, reuseExistingServer: true },
});
