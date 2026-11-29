import type { UserRepository } from "../domain/ports.js";
import type { KdfParams, Sealed, User } from "../domain/types.js";
import { ValidationError } from "./errors.js";

/** Hash lento para las claves de entrar (scrypt, ver infrastructure/http/passwordHash.ts). */
export interface Hasher {
  hash(secret: string): string;
  verify(secret: string, stored: string): boolean;
}

export interface Credentials {
  /** La clave de entrar, derivada de la contraseña en el navegador (base64 de 32 bytes). */
  auth: string;
  kdf: KdfParams;
  wrappedKey: Sealed;
}

export interface Registration extends Credentials {
  email: string;
  recoveryAuth: string;
  recoveryKey: Sealed;
  /** La bóveda inicial, ya cifrada. */
  vault: Sealed;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KEY = /^[A-Za-z0-9+/]{43}=$/; // 32 bytes en base64
const BASE64 = /^[A-Za-z0-9+/]+=*$/;
/** Por debajo de esto, PBKDF2 frena poco a quien pruebe contraseñas: el navegador usa 600.000. */
export const MIN_ITERATIONS = 100_000;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

function validEmail(email: unknown): string {
  if (typeof email !== "string" || email.length > 254 || !EMAIL.test(email.trim())) throw new ValidationError("El email no es válido");
  return normalizeEmail(email);
}

function validKey(value: unknown, what: string): string {
  if (typeof value !== "string" || !KEY.test(value)) throw new ValidationError(`${what} no es válida`);
  return value;
}

export function validSealed(value: unknown, what: string, maxLength: number): Sealed {
  const sealed = value as Partial<Sealed> | null;
  if (
    !sealed ||
    typeof sealed.iv !== "string" ||
    typeof sealed.data !== "string" ||
    !BASE64.test(sealed.iv) ||
    !BASE64.test(sealed.data) ||
    sealed.iv.length > 24 ||
    sealed.data.length > maxLength
  ) {
    throw new ValidationError(`${what} no es válida`);
  }
  return { iv: sealed.iv, data: sealed.data };
}

function validCredentials(input: Partial<Credentials>): Credentials {
  const kdf = input.kdf as Partial<KdfParams> | undefined;
  if (!kdf || typeof kdf.salt !== "string" || !BASE64.test(kdf.salt) || kdf.salt.length > 64) throw new ValidationError("La sal no es válida");
  if (!Number.isInteger(kdf.iterations) || kdf.iterations! < MIN_ITERATIONS || kdf.iterations! > 10_000_000) {
    throw new ValidationError("Las iteraciones no son válidas");
  }
  return {
    auth: validKey(input.auth, "La clave"),
    kdf: { salt: kdf.salt, iterations: kdf.iterations! },
    wrappedKey: validSealed(input.wrappedKey, "La clave envuelta", 200),
  };
}

export interface UserUseCasesOptions {
  users: UserRepository;
  hasher: Hasher;
  /** Parámetros falsos pero estables para un email que no existe: así /auth/params no dice quién tiene cuenta. */
  decoyKdf: (email: string) => KdfParams;
}

export function createUserUseCases({ users, hasher, decoyKdf }: UserUseCasesOptions) {
  // Para que entrar con un email que no existe tarde lo mismo que con una clave mala (no dice quién tiene cuenta).
  const decoyHash = hasher.hash("rumbo-decoy");
  const check = (secret: string, stored: string | undefined) => hasher.verify(secret, stored ?? decoyHash) && stored !== undefined;

  return {
    async kdfFor(email: unknown): Promise<KdfParams> {
      const clean = validEmail(email);
      return (await users.findByEmail(clean))?.kdf ?? decoyKdf(clean);
    },

    /** Crea la cuenta con su primera bóveda. Lanza ValidationError si el email ya tiene cuenta. */
    async register(input: Partial<Registration>): Promise<User> {
      const email = validEmail(input.email);
      const credentials = validCredentials(input);
      const recoveryAuth = validKey(input.recoveryAuth, "La clave de recuperación");
      const recoveryKey = validSealed(input.recoveryKey, "La clave de recuperación envuelta", 200);
      const vault = validSealed(input.vault, "La bóveda", VAULT_MAX_LENGTH);
      const user = await users.create(
        { email, authHash: hasher.hash(credentials.auth), kdf: credentials.kdf, wrappedKey: credentials.wrappedKey, recoveryAuthHash: hasher.hash(recoveryAuth), recoveryKey },
        vault,
      );
      if (!user) throw new ValidationError("Ya existe una cuenta con ese email. Entra con tu contraseña o recupérala.");
      return user;
    },

    /** El usuario si la clave es la buena; null si no (sin decir si el email existe). */
    async login(email: unknown, auth: unknown): Promise<User | null> {
      const user = await users.findByEmail(validEmail(email));
      return check(String(auth ?? ""), user?.authHash) ? user : null;
    },

    /** Con el código de recuperación, la clave de datos envuelta con él (para poner otra contraseña). */
    async recoveryKey(email: unknown, recoveryAuth: unknown): Promise<Sealed | null> {
      const user = await users.findByEmail(validEmail(email));
      return check(String(recoveryAuth ?? ""), user?.recoveryAuthHash) ? user!.recoveryKey : null;
    },

    /** Pone otra contraseña con el código de recuperación. Cierra las demás sesiones. */
    async recover(email: unknown, recoveryAuth: unknown, input: Partial<Credentials>): Promise<User | null> {
      const credentials = validCredentials(input);
      const user = await users.findByEmail(validEmail(email));
      if (!check(String(recoveryAuth ?? ""), user?.recoveryAuthHash)) return null;
      return users.updatePassword(user!.id, { authHash: hasher.hash(credentials.auth), kdf: credentials.kdf, wrappedKey: credentials.wrappedKey });
    },

    /** Cambia la contraseña sabiendo la actual. Cierra las demás sesiones. */
    async changePassword(userId: string, currentAuth: unknown, input: Partial<Credentials>): Promise<User | null> {
      const credentials = validCredentials(input);
      const user = await users.findById(userId);
      if (!check(String(currentAuth ?? ""), user?.authHash)) return null;
      return users.updatePassword(userId, { authHash: hasher.hash(credentials.auth), kdf: credentials.kdf, wrappedKey: credentials.wrappedKey });
    },

    /** Borra la cuenta y su bóveda, sin vuelta atrás. Pide la clave otra vez. */
    async remove(userId: string, auth: unknown): Promise<boolean> {
      const user = await users.findById(userId);
      if (!check(String(auth ?? ""), user?.authHash)) return false;
      await users.remove(userId);
      return true;
    },

    findById: (id: string) => users.findById(id),
  };
}

/** Una bóveda cifrada, como mucho (en base64). Los datos de una persona ocupan unos pocos KB. */
export const VAULT_MAX_LENGTH = 2_000_000;

export type UserUseCases = ReturnType<typeof createUserUseCases>;
