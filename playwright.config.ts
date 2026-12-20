import { defineConfig, devices } from '@playwright/test';

// The workflow builds the site once and hands the same dist/ to every
// shard, so there the preview serves it as it is. Everywhere else the
// site is rebuilt first.
const usesPrebuiltSite = process.env.E2E_PREBUILT_SITE === '1';
const previewCommand = 'npx astro preview --port 4321';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4321' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  // The tests run against the BUILT site, so they see what ships: rendered
  // math, the search index, hashed assets. Rebuild unless the workflow has
  // just built it; a reused server would serve stale pages.
  webServer: {
    command: usesPrebuiltSite ? previewCommand : `npm run build && ${previewCommand}`,
    url: 'http://localhost:4321',
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
