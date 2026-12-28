import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import { defineConfig } from "@playwright/test";

// On Linux without root, optional Chromium libraries can live here.
function browserEnv(): Record<string, string> | undefined {
  if (process.platform !== "linux") {
    return undefined;
  }
  const libs = path.join(homedir(), ".local", "lib", "playwright-deps");
  if (!existsSync(libs)) {
    return undefined;
  }
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value;
    }
  }
  env.LD_LIBRARY_PATH = env.LD_LIBRARY_PATH
    ? `${libs}:${env.LD_LIBRARY_PATH}`
    : libs;
  return env;
}

const env = browserEnv();

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/test-results",
  reporter: "list",
  workers: 1,
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: "http://localhost:5174",
    ...(env === undefined ? {} : { launchOptions: { env } }),
  },
  webServer: [
    {
      command: "uv run -m uvicorn backend.main:app --port 8001",
      url: "http://127.0.0.1:8001/api/health",
      reuseExistingServer: false,
      env: { UNDERCOVER_DB: "backend/e2e.db" },
    },
    {
      command: "npx vite dashboard --port 5174 --strictPort",
      url: "http://localhost:5174",
      reuseExistingServer: false,
      env: { UNDERCOVER_API_URL: "http://127.0.0.1:8001" },
    },
  ],
});
