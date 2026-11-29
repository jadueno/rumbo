import { emptyVault } from "../domain/vault";
import { api, type SignedIn } from "./api";
import { clearSession, getStoredEmail, storeDataKey, storeSession } from "./auth";
import {
  encryptJson,
  keysFromPassword,
  keysFromRecoveryCode,
  newDataKey,
  newKdfParams,
  newRecoveryCode,
  unwrapDataKey,
  wrapDataKey,
  type KdfParams,
} from "./crypto";

/**
 * Lo que hace el navegador para entrar, registrarse o recuperar la cuenta. La contraseña y el código de recuperación
 * no salen de aquí: al servidor solo llegan las claves de entrar que se derivan de ellos y bloques cifrados.
 */

/** Un servidor manipulado podría pedir menos vueltas para que la clave se pueda romper antes: no se acepta. */
const MIN_ITERATIONS = 100_000;
export const MIN_PASSWORD_LENGTH = 10;

function checkKdf(kdf: KdfParams): KdfParams {
  if (!Number.isInteger(kdf.iterations) || kdf.iterations < MIN_ITERATIONS) throw new Error("El servidor ha pedido un cifrado más débil del permitido.");
  return kdf;
}

function checkPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`La contraseña tiene que tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
}

/** Guarda la sesión con la clave de datos no extraíble (la que se usa para leer y guardar). */
async function startSession(signed: SignedIn, wrap: CryptoKey): Promise<void> {
  const dataKey = await unwrapDataKey(signed.wrappedKey, wrap);
  storeSession(signed.token, signed.email);
  await storeDataKey(dataKey);
}

/** Crea la cuenta con una bóveda vacía. Devuelve el código de recuperación: solo se ve esta vez. */
export async function register(email: string, password: string): Promise<{ recoveryCode: string }> {
  checkPassword(password);
  const kdf = newKdfParams();
  const keys = await keysFromPassword(password, kdf);
  const dataKey = await newDataKey();
  const recoveryCode = newRecoveryCode();
  const recovery = await keysFromRecoveryCode(recoveryCode);
  const signed = await api.register({
    email,
    auth: keys.auth,
    kdf,
    wrappedKey: await wrapDataKey(dataKey, keys.wrap),
    recoveryAuth: recovery.auth,
    recoveryKey: await wrapDataKey(dataKey, recovery.wrap),
    vault: await encryptJson(dataKey, emptyVault()),
  });
  await startSession(signed, keys.wrap);
  return { recoveryCode };
}

export async function login(email: string, password: string): Promise<void> {
  const keys = await keysFromPassword(password, checkKdf(await api.kdfFor(email)));
  await startSession(await api.login(email, keys.auth), keys.wrap);
}

/** Pone otra contraseña con el código de recuperación, sin perder los datos. */
export async function recover(email: string, recoveryCode: string, newPassword: string): Promise<void> {
  checkPassword(newPassword);
  const recovery = await keysFromRecoveryCode(recoveryCode);
  const dataKey = await unwrapDataKey(await api.recoveryKey(email, recovery.auth), recovery.wrap, true);
  const kdf = newKdfParams();
  const keys = await keysFromPassword(newPassword, kdf);
  const signed = await api.recover({ email, recoveryAuth: recovery.auth, auth: keys.auth, kdf, wrappedKey: await wrapDataKey(dataKey, keys.wrap) });
  await startSession(signed, keys.wrap);
}

function currentEmail(): string {
  const email = getStoredEmail();
  if (!email) throw new Error("No hay sesión. Vuelve a entrar.");
  return email;
}

/** Cambia la contraseña: vuelve a envolver la clave de datos con la nueva. Cierra las sesiones de otros dispositivos. */
export async function changePassword(current: string, next: string): Promise<void> {
  checkPassword(next);
  const email = currentEmail();
  const currentKeys = await keysFromPassword(current, checkKdf(await api.kdfFor(email)));
  // Entrar otra vez con la actual comprueba que es la buena y trae la clave de datos envuelta.
  const signedIn = await api.login(email, currentKeys.auth).catch(() => {
    throw new Error("La contraseña actual no es correcta");
  });
  const dataKey = await unwrapDataKey(signedIn.wrappedKey, currentKeys.wrap, true);
  const kdf = newKdfParams();
  const keys = await keysFromPassword(next, kdf);
  const signed = await api.changePassword({ currentAuth: currentKeys.auth, auth: keys.auth, kdf, wrappedKey: await wrapDataKey(dataKey, keys.wrap) });
  await startSession(signed, keys.wrap);
}

/** Borra la cuenta y todos sus datos del servidor. Pide la contraseña otra vez. */
export async function deleteAccount(password: string): Promise<void> {
  const email = currentEmail();
  const keys = await keysFromPassword(password, checkKdf(await api.kdfFor(email)));
  await api.deleteAccount(keys.auth);
  await clearSession();
}

export const logout = () => clearSession();
