import "dotenv/config";
import { pool } from "./infrastructure/db/pool.js";
import { buildServer } from "./infrastructure/http/server.js";

const port = Number(process.env.PORT ?? 3001);
const sessionSecret = process.env.SESSION_SECRET;

async function main() {
  if (!sessionSecret || sessionSecret.length < 32) {
    throw new Error("Falta SESSION_SECRET (32 caracteres o más) en backend/.env: firma las sesiones. Genera uno con `openssl rand -hex 32`.");
  }
  // RATE_LIMITS=off solo para la suite E2E, que crea muchas cuentas seguidas desde la misma IP.
  const app = await buildServer(pool, { sessionSecret, limits: process.env.RATE_LIMITS !== "off" });
  // Solo localhost por defecto: en el VPS la única puerta de entrada es nginx. HOST=0.0.0.0 para probar desde el móvil.
  await app.listen({ port, host: process.env.HOST ?? "127.0.0.1" });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
