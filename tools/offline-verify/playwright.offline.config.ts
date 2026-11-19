import { defineConfig, devices } from '@playwright/test';
// Same specs as playwright.config.ts, but served from the esbuild offline build (Vite is not installable here).
export default defineConfig({
  testDir: '../../tests/e2e', timeout: 60_000, retries: 0, reporter: [['list']], workers: 2,
  use: { baseURL: 'http://localhost:4173', trace: 'off' },
  webServer: { command: 'node build.mjs && node serve.mjs 4173', cwd: import.meta.dirname, port: 4173, reuseExistingServer: false, timeout: 120_000 },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } }, testMatch: /mobile\.spec\.ts/ },
  ],
});
