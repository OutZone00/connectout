import { defineConfig, devices } from "@playwright/test";

const port = process.env.PORT ?? "4173";
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  ...(process.env.E2E_EXTERNAL === "true" ? {} : {
    webServer: {
      command: "npm run start",
      url: `${baseURL}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  }),
});
