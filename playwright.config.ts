import { defineConfig } from '@playwright/test';
import { WEB_PORT } from './e2e/accounts';

const isCI = Boolean(process.env.CI);
const baseURL = `http://localhost:${WEB_PORT}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  // No GitHub, um por vez: o reconhecimento facial ocupa todo o processador
  workers: isCI ? 1 : 4,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    // Na máquina de quem desenvolve, usa o Chrome já instalado; no GitHub, o do Playwright
    channel: isCI ? undefined : 'chrome',
  },
  projects: [
    { name: 'login', testMatch: 'login.setup.ts' },
    { name: 'telas', testMatch: '*.spec.ts', dependencies: ['login'] },
  ],
  webServer: {
    command: 'node --import tsx e2e/server.ts',
    url: `${baseURL}/api/health`,
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
