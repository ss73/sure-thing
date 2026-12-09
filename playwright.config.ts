import { defineConfig, devices } from '@playwright/test';

// Set BASE_URL to test a deployed site, e.g. BASE_URL=https://<user>.github.io/sure-thing/ npm run e2e
const remote = process.env.BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  use: { baseURL: remote ?? 'http://localhost:4173/', ...devices['Pixel 7'] },
  webServer: remote ? undefined : { command: 'npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
});
