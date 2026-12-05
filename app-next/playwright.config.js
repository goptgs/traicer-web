const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'line',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    channel: 'chrome',
    locale: 'en-US',
  },
  webServer: {
    command: 'node tools/static-server.js',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    cwd: __dirname,
  },
});
