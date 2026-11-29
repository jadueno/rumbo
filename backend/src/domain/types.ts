/** Un bloque cifrado en el navegador (AES-GCM): el servidor lo guarda tal cual, sin poder leerlo. */
export interface Sealed {
  iv: string;
  data: string;
}

/** Con qué deriva el navegador las claves de la contraseña. No son secretos: se dan a quien intenta entrar. */
export interface KdfParams {
  salt: string;
  iterations: number;
}

export interface User {
  id: string;
  email: string;
  /** scrypt de la clave de entrar (ver passwordHash.ts); nunca la contraseña, que no sale del navegador. */
  authHash: string;
  kdf: KdfParams;
  /** La clave de datos envuelta con la contraseña. */
  wrappedKey: Sealed;
  /** scrypt de la clave de entrar que sale del código de recuperación. */
  recoveryAuthHash: string;
  /** La clave de datos envuelta con el código de recuperación. */
  recoveryKey: Sealed;
  sessionVersion: number;
}

export type NewUser = Omit<User, "id" | "sessionVersion">;

export interface StoredVault extends Sealed {
  /** Sube con cada guardado: si dos dispositivos guardan a la vez, el segundo se entera (ver vaults.ts). */
  version: number;
}
