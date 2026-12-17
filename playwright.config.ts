import { defineConfig, devices } from '@playwright/test';

// Em desenvolvimento local, PW_CHROMIUM aponta para um Chromium já instalado.
const chromiumLocal = process.env.PW_CHROMIUM ? { launchOptions: { executablePath: process.env.PW_CHROMIUM } } : {};
const motores = process.env.PW_SO_CHROMIUM
  ? [{ name: 'chromium', use: { ...devices['Desktop Chrome'], ...chromiumLocal } }]
  : [
      { name: 'chromium', use: devices['Desktop Chrome'] },
      { name: 'firefox', use: devices['Desktop Firefox'] },
      { name: 'webkit', use: devices['Desktop Safari'] },
    ];

/** 22.1: três motores, em 1366 × 768 e 390 × 844. */
export default defineConfig({
  testDir: 'testes/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  // O service worker impede o Playwright de simular o Supabase no WebKit; o teste do PWA o liga.
  use: { baseURL: 'http://localhost:4173', trace: 'off', serviceWorkers: 'block' },
  webServer: {
    command: 'npm run build -- --mode e2e && npx vite preview --port 4173 --strictPort',
    port: 4173,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: motores.flatMap((m) => [
    { name: `${m.name}-1366`, use: { ...m.use, viewport: { width: 1366, height: 768 } } },
    { name: `${m.name}-390`, use: { ...m.use, viewport: { width: 390, height: 844 }, hasTouch: m.name !== 'firefox', isMobile: m.name === 'chromium' } },
  ]),
});
