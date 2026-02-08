import { defineConfig, devices } from "@playwright/test"

/**
 * Playwright e2e for Bislett indoor app.
 * Run with mock + local dev so no Strava login or real DB required for save-overrides test.
 * Start dev server with: NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK=true LOCAL_DEV_ATHLETE_ID=9888040
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    { 
      name: "chromium", 
      use: { 
        ...devices["Desktop Chrome"], 
        headless: false,
      } 
    }
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK: "true",
      LOCAL_DEV_ATHLETE_ID: "9888040",
    },
  },
})
