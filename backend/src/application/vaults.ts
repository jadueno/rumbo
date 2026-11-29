import type { VaultRepository } from "../domain/ports.js";
import type { StoredVault } from "../domain/types.js";
import { VAULT_MAX_LENGTH, validSealed } from "./users.js";
import { ValidationError } from "./errors.js";

export type SaveResult = { saved: StoredVault } | { conflict: StoredVault };

export function createVaultUseCases(vaults: VaultRepository) {
  return {
    get: (userId: string) => vaults.get(userId),

    /**
     * Guarda la bóveda solo si nadie la ha cambiado desde que este dispositivo la leyó (`version`). Si otro dispositivo
     * guardó antes, devuelve la suya para que el navegador vuelva a aplicar el cambio encima, sin pisar nada.
     */
    async save(userId: string, input: unknown, version: unknown): Promise<SaveResult> {
      const sealed = validSealed(input, "La bóveda", VAULT_MAX_LENGTH);
      if (!Number.isInteger(version) || (version as number) < 1) throw new ValidationError("La versión no es válida");
      const saved = await vaults.save(userId, sealed, version as number);
      if (saved) return { saved };
      const current = await vaults.get(userId);
      if (!current) throw new ValidationError("La bóveda no existe");
      return { conflict: current };
    },
  };
}

export type VaultUseCases = ReturnType<typeof createVaultUseCases>;
