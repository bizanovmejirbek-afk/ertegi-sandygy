import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: "http://localhost:3100" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run build && npm run start -- -p 3100",
    url: "http://localhost:3100",
    env: {
      CONTENT_DIR: "tests/fixtures/content",
      // Class section on the in-memory store (no database): class ALMA-5B, 3 students.
      SYNYP_STORE: "memory",
      SYNYP_SEED: "tests/fixtures/synyp-seed-e2e.json",
      // Fixed test value, used only by the e2e server.
      SESSION_SECRET: "6e2e5e55a0c0ffee0123456789abcdef6e2e5e55a0c0ffee0123456789abcdef",
      // «Ақылды үкі» with a canned answer: no Claude call in tests.
      UKI_FAKE: "1",
    },
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
