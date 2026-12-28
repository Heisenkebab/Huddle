import { defineConfig, devices } from "@playwright/test";

import {
  env,
  PUBLIC_INSTANCE_URL,
  TEST_INSTANCE_PASSWORD,
} from "./e2e/support/env";

const isCI = !!process.env.CI;

// The secret key only works with its own stack, so .env must not pick another
// URL (in CI `npm run build` has already inlined the public ones)
const serverEnv = {
  NEXT_PUBLIC_SUPABASE_URL: env.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: env.SECRET_KEY,
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  // CI only installs Chromium, so mobile uses a Chromium-based device. Mobile
  // comes first because that's where the app is mainly used.
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  // CI runs `npm run build` beforehand, so it serves the production build
  webServer: [
    {
      command: isCI ? "npm run start" : "npm run dev",
      url: "http://localhost:3000",
      reuseExistingServer: !isCI,
      env: { ...serverEnv, INSTANCE_PASSWORD: TEST_INSTANCE_PASSWORD },
    },
    // Only in CI, because `next dev` can't run twice in one directory
    ...(isCI
      ? [
          {
            command: "npm run start -- -p 3001",
            url: PUBLIC_INSTANCE_URL,
            reuseExistingServer: false,
            // Empty instead of missing, so .env can't set one
            env: { ...serverEnv, INSTANCE_PASSWORD: "" },
          },
        ]
      : []),
  ],
});
