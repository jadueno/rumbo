import { describe, expect, it } from "vitest";
import {
  decryptJson,
  encryptJson,
  isRecoveryCode,
  keysFromPassword,
  keysFromRecoveryCode,
  newDataKey,
  newKdfParams,
  newRecoveryCode,
  unwrapDataKey,
  wrapDataKey,
} from "./crypto";

// Pocas vueltas en los tests: el coste de PBKDF2 no cambia lo que se comprueba.
const fast = () => ({ ...newKdfParams(), iterations: 1000 });

describe("cifrado de la bóveda", () => {
  it("la misma contraseña y sal dan la misma clave de entrar; otra contraseña u otra sal, otra", async () => {
    const params = fast();
    const a = await keysFromPassword("caballo grapa batería", params);
    const b = await keysFromPassword("caballo grapa batería", params);
    expect(a.auth).toBe(b.auth);
    expect((await keysFromPassword("otra", params)).auth).not.toBe(a.auth);
    expect((await keysFromPassword("caballo grapa batería", fast())).auth).not.toBe(a.auth);
  });

  it("cifra y descifra los datos con la clave envuelta por la contraseña, y falla con otra contraseña", async () => {
    const params = fast();
    const dataKey = await newDataKey();
    const wrapped = await wrapDataKey(dataKey, (await keysFromPassword("buena", params)).wrap);
    const sealed = await encryptJson(dataKey, { sueldo: 2000, nombre: "Ana" });
    expect(sealed.data).not.toContain("Ana");

    const unwrapped = await unwrapDataKey(wrapped, (await keysFromPassword("buena", params)).wrap);
    expect(await decryptJson(unwrapped, sealed)).toEqual({ sueldo: 2000, nombre: "Ana" });
    await expect(unwrapDataKey(wrapped, (await keysFromPassword("mala", params)).wrap)).rejects.toThrow();
  });

  it("el código de recuperación desenvuelve la misma clave, aunque se escriba con minúsculas y sin guiones", async () => {
    const code = newRecoveryCode();
    expect(code).toMatch(/^([A-Z2-9]{4}-){7}[A-Z2-9]{4}$/);
    expect(isRecoveryCode(code.toLowerCase().replace(/-/g, " "))).toBe(true);
    expect(isRecoveryCode("ABCD")).toBe(false);

    const dataKey = await newDataKey();
    const sealed = await encryptJson(dataKey, [1, 2, 3]);
    const wrapped = await wrapDataKey(dataKey, (await keysFromRecoveryCode(code)).wrap);
    const back = await unwrapDataKey(wrapped, (await keysFromRecoveryCode(code.toLowerCase().replace(/-/g, ""))).wrap, true);
    expect(await decryptJson(back, sealed)).toEqual([1, 2, 3]);
    // Con la clave extraíble se puede volver a envolver con otra contraseña (recuperar la cuenta).
    const rewrapped = await wrapDataKey(back, (await keysFromPassword("nueva", fast())).wrap);
    expect(rewrapped.data).toBeTruthy();
  });

  it("la clave para usar la app no se puede sacar del navegador", async () => {
    const params = fast();
    const keys = await keysFromPassword("x", params);
    const wrapped = await wrapDataKey(await newDataKey(), keys.wrap);
    const key = await unwrapDataKey(wrapped, keys.wrap);
    await expect(globalThis.crypto.subtle.exportKey("raw", key)).rejects.toThrow();
  });
});
