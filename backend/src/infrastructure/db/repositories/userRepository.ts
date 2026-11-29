import type { Pool } from "pg";
import type { UserRepository } from "../../../domain/ports.js";
import type { User } from "../../../domain/types.js";

interface UserRow {
  id: string;
  email: string;
  auth_hash: string;
  kdf_salt: string;
  kdf_iterations: number;
  wrapped_key_iv: string;
  wrapped_key_data: string;
  recovery_auth_hash: string;
  recovery_key_iv: string;
  recovery_key_data: string;
  session_version: number;
}

const toUser = (row: UserRow): User => ({
  id: row.id,
  email: row.email,
  authHash: row.auth_hash,
  kdf: { salt: row.kdf_salt, iterations: row.kdf_iterations },
  wrappedKey: { iv: row.wrapped_key_iv, data: row.wrapped_key_data },
  recoveryAuthHash: row.recovery_auth_hash,
  recoveryKey: { iv: row.recovery_key_iv, data: row.recovery_key_data },
  sessionVersion: row.session_version,
});

export function createUserRepository(pool: Pool): UserRepository {
  return {
    async findByEmail(email) {
      const { rows } = await pool.query<UserRow>("select * from users where lower(email) = lower($1)", [email]);
      return rows[0] ? toUser(rows[0]) : null;
    },

    async findById(id) {
      const { rows } = await pool.query<UserRow>("select * from users where id = $1", [id]);
      return rows[0] ? toUser(rows[0]) : null;
    },

    async create(user, vault) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const { rows } = await client.query<UserRow>(
          `insert into users (email, auth_hash, kdf_salt, kdf_iterations, wrapped_key_iv, wrapped_key_data,
             recovery_auth_hash, recovery_key_iv, recovery_key_data)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           on conflict do nothing
           returning *`,
          [user.email, user.authHash, user.kdf.salt, user.kdf.iterations, user.wrappedKey.iv, user.wrappedKey.data, user.recoveryAuthHash, user.recoveryKey.iv, user.recoveryKey.data],
        );
        if (!rows[0]) {
          await client.query("rollback");
          return null;
        }
        await client.query("insert into vaults (user_id, iv, data) values ($1, $2, $3)", [rows[0].id, vault.iv, vault.data]);
        await client.query("commit");
        return toUser(rows[0]);
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    },

    async updatePassword(id, change) {
      const { rows } = await pool.query<UserRow>(
        `update users set auth_hash = $2, kdf_salt = $3, kdf_iterations = $4, wrapped_key_iv = $5, wrapped_key_data = $6,
           session_version = session_version + 1
         where id = $1 returning *`,
        [id, change.authHash, change.kdf.salt, change.kdf.iterations, change.wrappedKey.iv, change.wrappedKey.data],
      );
      return toUser(rows[0]!);
    },

    async remove(id) {
      await pool.query("delete from users where id = $1", [id]);
    },
  };
}
