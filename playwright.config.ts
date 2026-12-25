import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const patientState = path.join(__dirname, "e2e/.auth/patient.json");
const staffState = path.join(__dirname, "e2e/.auth/staff.json");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  timeout: 60_000,
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: "public",
      testMatch: /layout-and-wcag\.spec\.ts/,
      grep: /public routes/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "patient",
      testMatch: /layout-and-wcag\.spec\.ts/,
      grep: /patient routes/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: patientState },
    },
    {
      name: "staff",
      testMatch: /layout-and-wcag\.spec\.ts/,
      grep: /staff routes/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: staffState },
    },
  ],
  webServer: process.env.PLAYWRIGHT_SKIP_WEBSERVER
    ? undefined
    : {
        command: "pnpm start",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
