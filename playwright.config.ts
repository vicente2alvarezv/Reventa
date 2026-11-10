import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: "http://localhost:3000", channel: "chrome" },
  projects: [
    { name: "movil", use: { ...devices["iPhone 13"], channel: "chrome", browserName: "chromium" } },
    { name: "escritorio", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: { command: "pnpm start -p 3000", url: "http://localhost:3000", reuseExistingServer: true },
});
