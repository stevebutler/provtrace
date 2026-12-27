import { defineConfig, devices } from "@playwright/test";

const rawExternalBaseURL = process.env.PLAYWRIGHT_BASE_URL?.trim();
const externalBaseURL = rawExternalBaseURL
  ? `${rawExternalBaseURL.replace(/\/+$/, "")}/`
  : undefined;
const defaultBaseURL = "http://127.0.0.1:4173/";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [["html", { open: "never" }], ["list"]],
  use: {
    baseURL: externalBaseURL || defaultBaseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    acceptDownloads: true,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: externalBaseURL
    ? undefined
    : {
        command: "npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
        url: defaultBaseURL,
        reuseExistingServer: false,
        timeout: 120_000,
        // Force offline showcase mode at "/" even if .env.local exists.
        env: {
          ...process.env,
          VITE_CONVEX_URL: "",
          VITE_BASE_PATH: "/",
        },
      },
});
