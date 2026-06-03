import { defineConfig } from "@playwright/test";

/**
 * Playwright E2E configuration for ReefScope.
 * Expects backend on :8000 and frontend on :5173 (default Vite dev port).
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: 0,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },

  use: {
    baseURL: "http://localhost:5173",
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },

  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],

  webServer: [
    {
      command: "cd backend && python -m uvicorn app.main:app --port 8000",
      port: 8000,
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "cd frontend && npm run dev -- --port 5173",
      port: 5173,
      reuseExistingServer: true,
      timeout: 30_000,
    },
  ],
});
