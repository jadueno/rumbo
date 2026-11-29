import type { Pool } from "pg";
import type { VaultRepository } from "../../../domain/ports.js";
import type { StoredVault } from "../../../domain/types.js";

export function createVaultRepository(pool: Pool): VaultRepository {
  return {
    async get(userId) {
      const { rows } = await pool.query<StoredVault>("select iv, data, version from vaults where user_id = $1", [userId]);
      return rows[0] ?? null;
    },

    async save(userId, vault, expectedVersion) {
      const { rows } = await pool.query<StoredVault>(
        `update vaults set iv = $2, data = $3, version = version + 1, updated_at = now()
         where user_id = $1 and version = $4 returning iv, data, version`,
        [userId, vault.iv, vault.data, expectedVersion],
      );
      return rows[0] ?? null;
    },
  };
}
