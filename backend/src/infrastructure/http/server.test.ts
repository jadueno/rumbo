import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createTestPool, resetDatabase } from "../../test/testPool.js";
import { buildServer } from "./server.js";

let pool: Pool;
let app: FastifyInstance;

// Lo que mandaría el navegador: claves de 32 bytes en base64 y bloques cifrados (aquí, bytes al azar).
const key = () => randomBytes(32).toString("base64");
const sealed = (size = 64) => ({ iv: randomBytes(12).toString("base64"), data: randomBytes(size).toString("base64") });
const kdf = { salt: randomBytes(16).toString("base64"), iterations: 600_000 };

function registration(email = "ana@example.com") {
  return { email, auth: key(), kdf, wrappedKey: sealed(48), recoveryAuth: key(), recoveryKey: sealed(48), vault: sealed() };
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

beforeAll(async () => {
  pool = createTestPool();
  app = await buildServer(pool, { logger: false, sessionSecret: "x".repeat(64), limits: false });
});

afterEach(() => resetDatabase(pool));

afterAll(async () => {
  await app.close();
  await pool.end();
});

async function register(body = registration()) {
  const res = await app.inject({ method: "POST", url: "/auth/register", payload: body });
  return { res, body, token: res.json().token as string };
}

describe("cuentas", () => {
  it("se registra con su primera bóveda y entra con la misma clave", async () => {
    const { res, body } = await register();
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ email: "ana@example.com", kdf, wrappedKey: body.wrappedKey });

    const login = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "ANA@example.com ", auth: body.auth } });
    expect(login.statusCode).toBe(200);
    const vault = await app.inject({ method: "GET", url: "/vault", headers: bearer(login.json().token) });
    expect(vault.json()).toEqual({ ...body.vault, version: 1 });
  });

  it("no deja dos cuentas con el mismo email ni datos con mala forma", async () => {
    await register();
    expect((await register()).res.statusCode).toBe(400);
    const bad = await app.inject({ method: "POST", url: "/auth/register", payload: { ...registration("otra@example.com"), kdf: { ...kdf, iterations: 10 } } });
    expect(bad.statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/auth/register", payload: { ...registration(), email: "no-es-email" } })).statusCode).toBe(400);
  });

  it("con una clave mala o un email desconocido responde igual, y no dice quién tiene cuenta", async () => {
    const { body } = await register();
    const wrong = await app.inject({ method: "POST", url: "/auth/login", payload: { email: body.email, auth: key() } });
    const unknown = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "nadie@example.com", auth: key() } });
    expect(wrong.statusCode).toBe(401);
    expect(unknown.json()).toEqual(wrong.json());

    const real = await app.inject({ method: "POST", url: "/auth/params", payload: { email: body.email } });
    expect(real.json().kdf).toEqual(kdf);
    const decoy1 = await app.inject({ method: "POST", url: "/auth/params", payload: { email: "nadie@example.com" } });
    const decoy2 = await app.inject({ method: "POST", url: "/auth/params", payload: { email: "nadie@example.com" } });
    expect(decoy1.json().kdf).toEqual(decoy2.json().kdf);
    expect(decoy1.json().kdf.iterations).toBe(600_000);
  });

  it("cambiar la contraseña cierra las otras sesiones", async () => {
    const { body, token } = await register();
    const change = await app.inject({
      method: "POST",
      url: "/auth/password",
      headers: bearer(token),
      payload: { currentAuth: body.auth, auth: key(), kdf, wrappedKey: sealed(48) },
    });
    expect(change.statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/vault", headers: bearer(token) })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/vault", headers: bearer(change.json().token) })).statusCode).toBe(200);
    const wrongCurrent = await app.inject({
      method: "POST",
      url: "/auth/password",
      headers: bearer(change.json().token),
      payload: { currentAuth: body.auth, auth: key(), kdf, wrappedKey: sealed(48) },
    });
    expect(wrongCurrent.statusCode).toBe(401);
  });

  it("con el código de recuperación se pone otra contraseña sin perder la bóveda", async () => {
    const { body } = await register();
    const bad = await app.inject({ method: "POST", url: "/auth/recovery-key", payload: { email: body.email, recoveryAuth: key() } });
    expect(bad.statusCode).toBe(401);
    const good = await app.inject({ method: "POST", url: "/auth/recovery-key", payload: { email: body.email, recoveryAuth: body.recoveryAuth } });
    expect(good.json().recoveryKey).toEqual(body.recoveryKey);

    const newAuth = key();
    const recovered = await app.inject({
      method: "POST",
      url: "/auth/recover",
      payload: { email: body.email, recoveryAuth: body.recoveryAuth, auth: newAuth, kdf, wrappedKey: sealed(48) },
    });
    expect(recovered.statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/auth/login", payload: { email: body.email, auth: newAuth } })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/vault", headers: bearer(recovered.json().token) })).json().data).toBe(body.vault.data);
  });

  it("borrar la cuenta pide la contraseña y se lleva la bóveda", async () => {
    const { body, token } = await register();
    expect((await app.inject({ method: "POST", url: "/auth/delete", headers: bearer(token), payload: { auth: key() } })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: "/auth/delete", headers: bearer(token), payload: { auth: body.auth } })).statusCode).toBe(204);
    expect((await app.inject({ method: "GET", url: "/vault", headers: bearer(token) })).statusCode).toBe(401);
    const { rows } = await pool.query("select count(*)::int as n from vaults");
    expect(rows[0].n).toBe(0);
  });
});

describe("bóveda", () => {
  it("sin sesión no hay nada", async () => {
    expect((await app.inject({ method: "GET", url: "/vault" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/vault", headers: bearer("inventado") })).statusCode).toBe(401);
  });

  it("guarda con la versión que leyó; si otro dispositivo guardó antes, devuelve la suya", async () => {
    const { token } = await register();
    const first = sealed();
    const saved = await app.inject({ method: "PUT", url: "/vault", headers: bearer(token), payload: { ...first, version: 1 } });
    expect(saved.json()).toEqual({ version: 2 });

    const stale = await app.inject({ method: "PUT", url: "/vault", headers: bearer(token), payload: { ...sealed(), version: 1 } });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().vault).toEqual({ ...first, version: 2 });
  });

  it("rechaza lo que no es un bloque cifrado", async () => {
    const { token } = await register();
    const res = await app.inject({ method: "PUT", url: "/vault", headers: bearer(token), payload: { iv: "<script>", data: "x", version: 1 } });
    expect(res.statusCode).toBe(400);
  });

  it("cada usuario solo ve su bóveda", async () => {
    const ana = await register();
    const luis = await register(registration("luis@example.com"));
    const anaVault = await app.inject({ method: "GET", url: "/vault", headers: bearer(ana.token) });
    const luisVault = await app.inject({ method: "GET", url: "/vault", headers: bearer(luis.token) });
    expect(anaVault.json().data).toBe(ana.body.vault.data);
    expect(luisVault.json().data).toBe(luis.body.vault.data);
  });
});
