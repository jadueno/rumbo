import { defineConfig, devices } from "@playwright/test";

const BACKEND_PORT = 3098;
const FRONTEND_PORT = 5198;

// Suite E2E de camino feliz contra un backend + Postgres de test reales (nunca
// contra los datos reales — ver global-setup.ts). Complementa, no sustituye, a
// los tests unitarios/de componentes de src/ y a los de application/ del backend.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    trace: "retain-on-failure",
    // Con la elección de cookies ya hecha: si no, el aviso tapa los botones de abajo en la primera visita.
    storageState: "./e2e/sin-aviso-de-cookies.json",
  },
  webServer: [
    {
      command: "npm run dev",
      cwd: "backend",
      port: BACKEND_PORT,
      reuseExistingServer: !process.env.CI,
      // Cada test crea su cuenta: sin límites de intentos por IP (el registro permite 5 por hora).
      env: { PORT: String(BACKEND_PORT), DATABASE_URL: process.env.TEST_DATABASE_URL ?? "", SESSION_SECRET: "e2e".repeat(16), RATE_LIMITS: "off" },
    },
    {
      command: `npx vite --port ${FRONTEND_PORT}`,
      port: FRONTEND_PORT,
      reuseExistingServer: !process.env.CI,
      env: { VITE_API_URL: `http://localhost:${BACKEND_PORT}` },
    },
  ],
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
