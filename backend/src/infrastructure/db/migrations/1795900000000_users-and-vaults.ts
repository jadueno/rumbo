import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

/**
 * Cuentas de usuario y sus bóvedas (2026-11-29): Rumbo deja de ser de una sola persona. Los datos de cada uno viven en
 * `vaults` cifrados en su navegador con una clave que el servidor nunca tiene (ver ARCHITECTURE.md, «Cifrado de
 * extremo a extremo»): aquí solo hay bloques que no se pueden leer.
 *
 * - `auth_hash`: scrypt de la clave de entrar que manda el navegador (derivada de la contraseña, no la contraseña).
 * - `kdf_salt`/`kdf_iterations`: con qué deriva el navegador las claves de la contraseña (no son secretos).
 * - `wrapped_key_*`: la clave de datos envuelta con la contraseña; `recovery_*`, la misma envuelta con el código de
 *   recuperación, y el scrypt de la clave de entrar que sale de ese código.
 * - `session_version`: sube al cambiar la contraseña o cerrar todas las sesiones; invalida los tokens anteriores.
 *
 * Las tablas de antes (accounts, incomes…) se quedan hasta pasar los datos reales a una bóveda; las borra una migración
 * posterior.
 */
export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("users", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    email: { type: "text", notNull: true },
    auth_hash: { type: "text", notNull: true },
    kdf_salt: { type: "text", notNull: true },
    kdf_iterations: { type: "integer", notNull: true },
    wrapped_key_iv: { type: "text", notNull: true },
    wrapped_key_data: { type: "text", notNull: true },
    recovery_auth_hash: { type: "text", notNull: true },
    recovery_key_iv: { type: "text", notNull: true },
    recovery_key_data: { type: "text", notNull: true },
    session_version: { type: "integer", notNull: true, default: 1 },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.createIndex("users", "lower(email)", { unique: true, name: "users_email_unique" });

  pgm.createTable("vaults", {
    user_id: { type: "uuid", primaryKey: true, references: "users", onDelete: "CASCADE" },
    iv: { type: "text", notNull: true },
    data: { type: "text", notNull: true },
    version: { type: "integer", notNull: true, default: 1 },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("vaults");
  pgm.dropTable("users");
}
