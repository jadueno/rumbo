import { describe, expect, it } from "vitest";
import type { UserRepository } from "../domain/ports.js";
import type { Sealed, User } from "../domain/types.js";
import { createUserUseCases, type Registration } from "./users.js";
import { ValidationError } from "./errors.js";

// Hasher de mentira (rápido): los tests miran la lógica, no scrypt.
const hasher = { hash: (s: string) => `h:${s}`, verify: (s: string, stored: string) => stored === `h:${s}` };

function memoryUsers(): UserRepository {
  const users = new Map<string, User>();
  return {
    findByEmail: async (email) => [...users.values()].find((u) => u.email === email) ?? null,
    findById: async (id) => users.get(id) ?? null,
    create: async (user) => {
      if ([...users.values()].some((u) => u.email === user.email)) return null;
      const created = { ...user, id: `u${users.size + 1}`, sessionVersion: 1 };
      users.set(created.id, created);
      return created;
    },
    updatePassword: async (id, change) => {
      const user = { ...users.get(id)!, ...change, sessionVersion: users.get(id)!.sessionVersion + 1 };
      users.set(id, user);
      return user;
    },
    remove: async (id) => void users.delete(id),
  };
}

const key = (c: string) => c.repeat(43) + "=";
const sealed: Sealed = { iv: "aXY=", data: "ZGF0b3M=" };
const kdf = { salt: "c2Fs", iterations: 600_000 };
const registration = (overrides: Partial<Registration> = {}): Partial<Registration> => ({
  email: " Ana@Example.com ",
  auth: key("a"),
  kdf,
  wrappedKey: sealed,
  recoveryAuth: key("r"),
  recoveryKey: sealed,
  vault: sealed,
  ...overrides,
});

function setup() {
  return createUserUseCases({ users: memoryUsers(), hasher, decoyKdf: (email) => ({ salt: `decoy-${email}`, iterations: 600_000 }) });
}

describe("cuentas de usuario", () => {
  it("guarda el email normalizado y solo la huella de las claves", async () => {
    const users = setup();
    const user = await users.register(registration());
    expect(user.email).toBe("ana@example.com");
    expect(user.authHash).toBe(`h:${key("a")}`);
    await expect(users.register(registration())).rejects.toThrow("Ya existe una cuenta");
  });

  it("rechaza datos con mala forma y un cifrado débil", async () => {
    const users = setup();
    await expect(users.register(registration({ email: "no-es-email" }))).rejects.toThrow(ValidationError);
    await expect(users.register(registration({ auth: "corta" }))).rejects.toThrow("La clave");
    await expect(users.register(registration({ kdf: { ...kdf, iterations: 1000 } }))).rejects.toThrow("iteraciones");
  });

  it("para un email desconocido da parámetros señuelo, y entrar mal no dice si existe", async () => {
    const users = setup();
    await users.register(registration());
    expect(await users.kdfFor("ana@example.com")).toEqual(kdf);
    expect(await users.kdfFor("nadie@example.com")).toEqual({ salt: "decoy-nadie@example.com", iterations: 600_000 });
    expect(await users.login("ana@example.com", key("x"))).toBeNull();
    expect(await users.login("nadie@example.com", key("a"))).toBeNull();
    expect((await users.login("ANA@example.com", key("a")))?.email).toBe("ana@example.com");
  });

  it("recuperar o cambiar la contraseña sube la versión de sesión; borrar pide la clave", async () => {
    const users = setup();
    const user = await users.register(registration());
    expect(await users.recover(user.email, key("x"), { auth: key("b"), kdf, wrappedKey: sealed })).toBeNull();
    const recovered = await users.recover(user.email, key("r"), { auth: key("b"), kdf, wrappedKey: sealed });
    expect(recovered?.sessionVersion).toBe(2);
    expect(await users.changePassword(user.id, key("a"), { auth: key("c"), kdf, wrappedKey: sealed })).toBeNull();
    expect((await users.changePassword(user.id, key("b"), { auth: key("c"), kdf, wrappedKey: sealed }))?.sessionVersion).toBe(3);
    expect(await users.remove(user.id, key("b"))).toBe(false);
    expect(await users.remove(user.id, key("c"))).toBe(true);
    expect(await users.findById(user.id)).toBeNull();
  });
});
