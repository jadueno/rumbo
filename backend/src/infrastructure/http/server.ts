import { createHmac } from "node:crypto";
import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import type { Pool } from "pg";
import { createUserUseCases } from "../../application/users.js";
import { createVaultUseCases } from "../../application/vaults.js";
import { createUserRepository } from "../db/repositories/userRepository.js";
import { createVaultRepository } from "../db/repositories/vaultRepository.js";
import { isAllowedOrigin } from "./corsOrigin.js";
import { hashPassword, verifyPassword } from "./passwordHash.js";
import { registerRoutes } from "./routes.js";

export interface ServerOptions {
  logger?: boolean;
  /** Firma los tokens de sesión y los parámetros señuelo. Si cambia, todas las sesiones caducan. */
  sessionSecret: string;
  /** Vueltas de PBKDF2 de los parámetros señuelo: las mismas que usa el navegador, para que no se distingan. */
  decoyIterations?: number;
  /** Límites de intentos por IP (por defecto, sí). */
  limits?: boolean;
}

export async function buildServer(pool: Pool, options: ServerOptions) {
  const app = Fastify({ logger: options.logger ?? true, bodyLimit: 3 * 1024 * 1024 });
  // CSP desactivada a propósito: esta API solo devuelve JSON, nunca HTML.
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, { origin: isAllowedOrigin, methods: ["GET", "POST", "PUT", "OPTIONS"] });
  if (options.limits !== false) await app.register(rateLimit, { max: 300, timeWindow: "1 minute" });

  app.get("/health", async () => ({ status: "ok" }));

  const users = createUserUseCases({
    users: createUserRepository(pool),
    hasher: { hash: hashPassword, verify: verifyPassword },
    // Una sal estable por email, sacada del secreto: el mismo email desconocido recibe siempre la misma.
    decoyKdf: (email) => ({
      salt: createHmac("sha256", options.sessionSecret).update(`decoy:${email}`).digest().subarray(0, 16).toString("base64"),
      iterations: options.decoyIterations ?? 600_000,
    }),
  });
  registerRoutes(app, { users, vaults: createVaultUseCases(createVaultRepository(pool)), sessionSecret: options.sessionSecret, limits: options.limits });

  return app;
}
