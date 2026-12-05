// E2E smoke test: `npx playwright test --trace off`
// Self-contained: recreates its own database (swapit_e2e – never `swapit` or `swapit_test`)
// and serves the app with `php -S` on a free port.
import { defineConfig, devices } from '@playwright/test';
import { createServer } from 'node:net';

const E2E_DB = 'swapit_e2e';

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

// Worker processes inherit the env, so the port is chosen once (in the main process).
process.env.E2E_PORT ??= String(await freePort());
const port = process.env.E2E_PORT;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '*.spec.mjs',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'mobile-chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        hasTouch: true,
        permissions: [], // geolocation is not granted → denied
      },
    },
  ],
  webServer: {
    command: `php database/migrate.php --fresh --seed --db=${E2E_DB} && php -S 127.0.0.1:${port} -t public public/router.php`,
    url: `${baseURL}/api/categories`,
    env: { DB_NAME: E2E_DB },
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'ignore',
  },
});
