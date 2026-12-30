import { defineConfig, devices } from '@playwright/test';

const PUERTO_PREVIEW = 4173;
const URL_BASE_PREVIEW = `http://127.0.0.1:${PUERTO_PREVIEW}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: URL_BASE_PREVIEW,
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: 'dark',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium-escritorio',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 2,
        locale: 'es-ES',
        timezoneId: 'Europe/Madrid',
      },
    },
  ],
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${PUERTO_PREVIEW} --strictPort`,
    url: URL_BASE_PREVIEW,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
