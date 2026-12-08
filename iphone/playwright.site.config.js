import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'site.spec.js',
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:4174',
    browserName: 'webkit',
    locale: 'pt-BR',
  },
  webServer: {
    command: 'python3 -m http.server 4174 --bind 127.0.0.1 --directory ..',
    url: 'http://127.0.0.1:4174/index.html',
    reuseExistingServer: true,
    timeout: 30000,
  },
});
