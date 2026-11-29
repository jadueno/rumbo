/**
 * Cifrado de extremo a extremo de la bóveda, con Web Crypto (lo que trae el navegador, sin librerías).
 *
 * De la contraseña sale, en el navegador, una clave maestra (PBKDF2, 600.000 vueltas) y de ella dos claves distintas
 * (HKDF): la de entrar, lo único que llega al servidor (que además la guarda con scrypt), y la de envolver. Los datos se
 * cifran con una clave de datos aleatoria (AES-GCM de 256 bits) que viaja envuelta con la de envolver. Así:
 * - El servidor nunca tiene la contraseña ni nada con lo que descifrar: solo bloques cifrados.
 * - Cambiar la contraseña solo vuelve a envolver la clave de datos; los datos no se tocan.
 * - El código de recuperación envuelve la misma clave de datos: con él se puede poner otra contraseña sin perder nada.
 */

export const PBKDF2_ITERATIONS = 600_000;

export interface KdfParams {
  /** Sal aleatoria de cada cuenta, en base64. */
  salt: string;
  iterations: number;
}

/** Un bloque cifrado con AES-GCM: el vector de inicio y el contenido, en base64. */
export interface Sealed {
  iv: string;
  data: string;
}

const subtle = () => globalThis.crypto.subtle;
const encoder = new TextEncoder();

export function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const random = (length: number) => globalThis.crypto.getRandomValues(new Uint8Array(length));

export function newKdfParams(): KdfParams {
  return { salt: toBase64(random(16)), iterations: PBKDF2_ITERATIONS };
}

/** Las dos claves que salen de un secreto: la de entrar (en base64, para mandarla) y la de envolver (no extraíble). */
export interface DerivedKeys {
  auth: string;
  wrap: CryptoKey;
}

async function fromSecret(secretBits: BufferSource, salt: Uint8Array<ArrayBuffer>, context: string): Promise<DerivedKeys> {
  const base = await subtle().importKey("raw", secretBits, "HKDF", false, ["deriveBits", "deriveKey"]);
  const hkdf = (info: string) => ({ name: "HKDF", hash: "SHA-256", salt, info: encoder.encode(`rumbo/${context}/${info}`) });
  const auth = await subtle().deriveBits(hkdf("auth"), base, 256);
  const wrap = await subtle().deriveKey(hkdf("wrap"), base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { auth: toBase64(auth), wrap };
}

/** Las claves de una contraseña. Lento a propósito (600.000 vueltas): es lo que frena a quien pruebe contraseñas. */
export async function keysFromPassword(password: string, params: KdfParams): Promise<DerivedKeys> {
  const salt = fromBase64(params.salt);
  const material = await subtle().importKey("raw", encoder.encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  const master = await subtle().deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: params.iterations }, material, 256);
  return fromSecret(master, salt, "password");
}

// ── Código de recuperación ────────────────────────────────────────────────────────────────────────────────────
// 20 bytes al azar (160 bits) escritos en base32 sin letras que se confundan: con tanta entropía no hace falta
// ralentizarlo como a una contraseña.

const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789"; // sin I, L, O, U, 0 ni 1
const RECOVERY_LENGTH = 32;

export function newRecoveryCode(): string {
  const chars: string[] = [];
  while (chars.length < RECOVERY_LENGTH) {
    for (const byte of random(64)) {
      // Rechazo para que todas las letras salgan con la misma probabilidad.
      if (byte < ALPHABET.length * Math.floor(256 / ALPHABET.length) && chars.length < RECOVERY_LENGTH) chars.push(ALPHABET[byte % ALPHABET.length]!);
    }
  }
  return chars.join("").match(/.{4}/g)!.join("-");
}

/** Normaliza lo que escribe la persona: mayúsculas, sin guiones ni espacios. El alfabeto no tiene letras que se
 * confundan entre sí, así que no hay nada más que corregir. */
export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, "");
}

export function isRecoveryCode(code: string): boolean {
  const clean = normalizeRecoveryCode(code);
  return clean.length === RECOVERY_LENGTH && [...clean].every((c) => ALPHABET.includes(c));
}

export async function keysFromRecoveryCode(code: string): Promise<DerivedKeys> {
  return fromSecret(encoder.encode(normalizeRecoveryCode(code)), encoder.encode("rumbo-recovery"), "recovery");
}

// ── Clave de datos y bloques cifrados ─────────────────────────────────────────────────────────────────────────

/** Una clave de datos nueva. Extraíble solo para poder envolverla al crear la cuenta. */
export async function newDataKey(): Promise<CryptoKey> {
  return subtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

async function seal(key: CryptoKey, plain: Uint8Array<ArrayBuffer>): Promise<Sealed> {
  const iv = random(12);
  const data = await subtle().encrypt({ name: "AES-GCM", iv }, key, plain);
  return { iv: toBase64(iv), data: toBase64(data) };
}

async function open(key: CryptoKey, sealed: Sealed): Promise<Uint8Array<ArrayBuffer>> {
  const plain = await subtle().decrypt({ name: "AES-GCM", iv: fromBase64(sealed.iv) }, key, fromBase64(sealed.data));
  return new Uint8Array(plain);
}

export async function wrapDataKey(dataKey: CryptoKey, wrap: CryptoKey): Promise<Sealed> {
  return seal(wrap, new Uint8Array(await subtle().exportKey("raw", dataKey)));
}

/**
 * Desenvuelve la clave de datos. `extractable` solo hace falta para volver a envolverla (cambiar la contraseña o
 * recuperar la cuenta); la que se guarda para usar la app no lo es, así un script malicioso no podría sacarla.
 * Con una clave equivocada falla: es así como se sabe que la contraseña o el código no son los buenos.
 */
export async function unwrapDataKey(wrapped: Sealed, wrap: CryptoKey, extractable = false): Promise<CryptoKey> {
  const raw = await open(wrap, wrapped);
  return subtle().importKey("raw", raw, "AES-GCM", extractable, ["encrypt", "decrypt"]);
}

export async function encryptJson(dataKey: CryptoKey, value: unknown): Promise<Sealed> {
  return seal(dataKey, encoder.encode(JSON.stringify(value)));
}

export async function decryptJson<T>(dataKey: CryptoKey, sealed: Sealed): Promise<T> {
  return JSON.parse(new TextDecoder().decode(await open(dataKey, sealed))) as T;
}
