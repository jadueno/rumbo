import type { NewUser, Sealed, StoredVault, User } from "./types.js";

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  /** Crea el usuario y su primera bóveda a la vez. Null si el email ya existe. */
  create(user: NewUser, vault: Sealed): Promise<User | null>;
  /** Cambia la contraseña (y con ello la clave de datos envuelta) y sube la versión de sesión. */
  updatePassword(id: string, change: { authHash: string; kdf: User["kdf"]; wrappedKey: Sealed }): Promise<User>;
  remove(id: string): Promise<void>;
}

export interface VaultRepository {
  get(userId: string): Promise<StoredVault | null>;
  /** Guarda solo si la versión guardada sigue siendo `expectedVersion`; si no, devuelve null (otro la cambió antes). */
  save(userId: string, vault: Sealed, expectedVersion: number): Promise<StoredVault | null>;
}
