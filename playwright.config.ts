import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;
/** Set to test a deployed site instead of building one here, e.g. E2E_BASE_URL=https://… */
const DEPLOYED = process.env.E2E_BASE_URL;

/**
 * A production build in a real browser. Locally the database is a fresh PGlite folder; in CI
 * it is the Postgres service (DATABASE_URL), migrated and seeded first. Tests create their own
 * documents and accounts, so they don't depend on each other or on the order they run in.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: DEPLOYED ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    // A colour caught halfway through a transition is not what a person sees.
    contextOptions: { reducedMotion: "reduce" },
    // Testing a deployed site from behind a proxy (as in some CI sandboxes): route through it.
    ...(DEPLOYED && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ },
  ],
  webServer: DEPLOYED
    ? undefined
    : {
        command: process.env.DATABASE_URL
          ? `npm run db:migrate && npm run db:seed && npm run build && npm run start -- -p ${PORT}`
          : `rm -rf .data/e2e && npm run build && npm run start -- -p ${PORT}`,
        url: `http://localhost:${PORT}/api/health`,
        // The writing assistant answers from a predictable stand-in, so tests never call Groq.
        env: {
          ASSISTANT_PROVIDER: "fake",
          ...(process.env.DATABASE_URL ? {} : { ALLOW_EMBEDDED_DB: "1", PGLITE_DIR: ".data/e2e" }),
        },
        timeout: 240_000,
        reuseExistingServer: !process.env.CI,
      },
});
