import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ValidationError } from "../../application/errors.js";
import type { UserUseCases } from "../../application/users.js";
import type { VaultUseCases } from "../../application/vaults.js";
import type { User } from "../../domain/types.js";
import { createSessionToken, verifySessionToken } from "./sessionToken.js";

declare module "fastify" {
  interface FastifyRequest {
    user?: User;
  }
}

export interface RouteOptions {
  users: UserUseCases;
  vaults: VaultUseCases;
  sessionSecret: string;
  /** Límites de intentos por IP. Los tests los quitan: registran muchas cuentas seguidas. */
  limits?: boolean;
}

/** Lo que el navegador necesita al entrar: el token, la clave de datos envuelta y con qué derivar las claves. */
const signedIn = (user: User, sessionSecret: string) => ({
  token: createSessionToken({ userId: user.id, sessionVersion: user.sessionVersion }, sessionSecret),
  email: user.email,
  kdf: user.kdf,
  wrappedKey: user.wrappedKey,
});

export function registerRoutes(app: FastifyInstance, { users, vaults, sessionSecret, limits = true }: RouteOptions): void {
  // Límite propio en lo que prueba claves: scrypt es caro a propósito, y 10 intentos por minuto sobran para una persona.
  const limit = (max: number, timeWindow: string) => ({ config: { rateLimit: limits ? { max, timeWindow } : (false as const) } });
  const STRICT = limit(10, "1 minute");
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ValidationError) return reply.code(400).send({ error: error.message });
    if ((error as { statusCode?: number }).statusCode === 429) return reply.code(429).send({ error: "Demasiados intentos. Espera un minuto." });
    app.log.error(error);
    return reply.code(500).send({ error: "Algo ha fallado en el servidor" });
  });

  /** Exige un token válido y vigente (la versión de sesión cambia al cambiar la contraseña). */
  async function requireUser(request: FastifyRequest, reply: FastifyReply) {
    const header = request.headers.authorization ?? "";
    const session = header.startsWith("Bearer ") ? verifySessionToken(header.slice(7), sessionSecret) : null;
    const user = session ? await users.findById(session.userId) : null;
    if (!user || user.sessionVersion !== session!.sessionVersion) return reply.code(401).send({ error: "Tu sesión ha caducado. Vuelve a entrar." });
    request.user = user;
  }

  // ── Cuentas ──
  app.post("/auth/params", STRICT, async (request) => ({ kdf: await users.kdfFor((request.body as { email?: string })?.email) }));

  app.post("/auth/register", limit(5, "1 hour"), async (request, reply) => {
    const user = await users.register(request.body as object);
    return reply.code(201).send(signedIn(user, sessionSecret));
  });

  app.post("/auth/login", STRICT, async (request, reply) => {
    const { email, auth } = (request.body ?? {}) as { email?: string; auth?: string };
    const user = await users.login(email, auth);
    if (!user) return reply.code(401).send({ error: "Email o contraseña incorrectos" });
    return signedIn(user, sessionSecret);
  });

  app.post("/auth/recovery-key", STRICT, async (request, reply) => {
    const { email, recoveryAuth } = (request.body ?? {}) as { email?: string; recoveryAuth?: string };
    const recoveryKey = await users.recoveryKey(email, recoveryAuth);
    if (!recoveryKey) return reply.code(401).send({ error: "El email o el código de recuperación no son correctos" });
    return { recoveryKey };
  });

  app.post("/auth/recover", STRICT, async (request, reply) => {
    const { email, recoveryAuth, ...credentials } = (request.body ?? {}) as { email?: string; recoveryAuth?: string };
    const user = await users.recover(email, recoveryAuth, credentials);
    if (!user) return reply.code(401).send({ error: "El email o el código de recuperación no son correctos" });
    return signedIn(user, sessionSecret);
  });

  app.post("/auth/password", { ...STRICT, preHandler: requireUser }, async (request, reply) => {
    const { currentAuth, ...credentials } = (request.body ?? {}) as { currentAuth?: string };
    const user = await users.changePassword(request.user!.id, currentAuth, credentials);
    if (!user) return reply.code(401).send({ error: "La contraseña actual no es correcta" });
    return signedIn(user, sessionSecret);
  });

  app.post("/auth/delete", { ...STRICT, preHandler: requireUser }, async (request, reply) => {
    const removed = await users.remove(request.user!.id, (request.body as { auth?: string })?.auth);
    if (!removed) return reply.code(401).send({ error: "La contraseña no es correcta" });
    return reply.code(204).send();
  });

  // ── Bóveda ──
  app.get("/vault", { preHandler: requireUser }, async (request, reply) => {
    const vault = await vaults.get(request.user!.id);
    return vault ?? reply.code(404).send({ error: "No hay bóveda" });
  });

  app.put("/vault", { preHandler: requireUser }, async (request, reply) => {
    const { iv, data, version } = (request.body ?? {}) as { iv?: string; data?: string; version?: number };
    const result = await vaults.save(request.user!.id, { iv, data }, version);
    if ("conflict" in result) return reply.code(409).send({ error: "La bóveda ha cambiado en otro dispositivo", vault: result.conflict });
    return { version: result.saved.version };
  });
}
