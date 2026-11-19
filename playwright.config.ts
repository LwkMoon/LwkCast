import { defineConfig, devices } from '@playwright/test';

// Chromium provides a synthetic camera so the permission/stream/cleanup paths can be tested without hardware.
const FAKE_CAMERA = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  webServer: { command: 'npm run build && npm run preview -- --port 4173', port: 4173, reuseExistingServer: true, timeout: 180_000 },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { args: FAKE_CAMERA } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions: { args: FAKE_CAMERA } } },
  ],
});
