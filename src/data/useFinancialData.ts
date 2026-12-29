import { useCallback, useEffect, useRef, useState } from "react";
import type {
  FlujoPositions,
  NewAccount,
  NewDebt,
  NewExpenseItem,
  NewIncomeSource,
  NewProperty,
  NewSavingsTracker,
  NewTransfer,
  Profile,
} from "../domain/types";
import * as ops from "../domain/vault";
import { financialProfileOf, needsOnboarding, parseVault, type VaultData } from "../domain/vault";
import { api, ApiError, type StoredVault } from "./api";
import { getDataKey, notifyUnauthorized } from "./auth";
import { decryptJson, encryptJson } from "./crypto";

type Operation = (vault: VaultData) => VaultData;

/** Cuántas veces se vuelve a aplicar un cambio si otro dispositivo guardó justo antes. */
const MAX_CONFLICT_RETRIES = 3;

const newId = () => globalThis.crypto.randomUUID();

/**
 * Los datos de la persona, desde su bóveda cifrada. La interfaz es la misma que cuando cada cosa era una petición a la
 * API, así que las pantallas no cambian: cada cambio se aplica en el navegador (con las reglas de domain/vault.ts), se
 * ve al momento y se guarda cifrado detrás. Si otro dispositivo guardó antes (409), se vuelve a aplicar el cambio
 * encima de lo suyo, sin pisar nada.
 */
export function useFinancialData(enabled = true) {
  const [vault, setVault] = useState<VaultData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const version = useRef(0);
  const key = useRef<CryptoKey | null>(null);
  // Los guardados van en fila: así cada uno parte de la versión que dejó el anterior.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);

  const open = useCallback(async (stored: StoredVault) => {
    const raw = await decryptJson<VaultData>(key.current!, stored);
    if (raw.format !== 1) throw new Error("Tus datos tienen un formato que esta versión de Rumbo no conoce. Recarga la página.");
    version.current = stored.version;
    return raw;
  }, []);

  const reload = useCallback(async () => {
    setError(null);
    try {
      key.current = await getDataKey();
      if (!key.current) {
        notifyUnauthorized();
        return;
      }
      const stored = await api.getVault();
      // Si hay cambios por guardar, lo de este dispositivo es lo más nuevo: no se pisa con lo del servidor.
      if (pending.current === 0) setVault(await open(stored));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return;
      setError(e instanceof Error ? e.message : "Error cargando los datos");
    } finally {
      setLoading(false);
    }
  }, [open]);

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  // Al volver a la pestaña o al móvil, trae lo que se haya cambiado desde otro dispositivo.
  useEffect(() => {
    if (!enabled) return;
    const refetchIfVisible = () => document.visibilityState === "visible" && reload();
    window.addEventListener("focus", reload);
    document.addEventListener("visibilitychange", refetchIfVisible);
    return () => {
      window.removeEventListener("focus", reload);
      document.removeEventListener("visibilitychange", refetchIfVisible);
    };
  }, [enabled, reload]);

  /** Guarda `next`; si otro dispositivo guardó antes, aplica `operation` sobre lo suyo y lo intenta otra vez. */
  const persist = useCallback(
    (next: VaultData, operation: Operation) => {
      pending.current++;
      setSaving(true);
      const job = queue.current.then(async () => {
        let candidate = next;
        for (let attempt = 0; ; attempt++) {
          try {
            const { version: saved } = await api.saveVault(await encryptJson(key.current!, candidate), version.current);
            version.current = saved;
            return;
          } catch (e) {
            if (!(e instanceof ApiError) || e.status !== 409 || attempt >= MAX_CONFLICT_RETRIES) throw e;
            candidate = operation(await open(e.body.vault as StoredVault));
            setVault(candidate);
          }
        }
      });
      queue.current = job.catch(() => {});
      return job
        .catch(async (e) => {
          // No se ha podido guardar: se vuelve a lo que hay en el servidor para no enseñar algo que no está guardado.
          setError(`No se ha podido guardar el último cambio (${e instanceof Error ? e.message : "error"}). Se ha deshecho.`);
          pending.current--;
          await reload();
          pending.current++;
          throw e;
        })
        .finally(() => {
          pending.current--;
          if (pending.current === 0) setSaving(false);
        });
    },
    [open, reload],
  );

  /** Aplica un cambio: se ve al momento y se guarda cifrado. Si no cumple las reglas, lanza el motivo (el formulario
   * lo enseña) y no cambia nada. */
  const apply = useCallback(
    async (operation: Operation) => {
      if (!vault) throw new Error("Los datos todavía se están cargando");
      const next = operation(vault);
      setVault(next);
      await persist(next, operation);
    },
    [vault, persist],
  );

  return {
    vault,
    profile: vault ? financialProfileOf(vault) : null,
    rawProfile: vault?.profile ?? null,
    accounts: vault?.accounts ?? [],
    trackers: vault?.trackers ?? [],
    properties: vault?.properties ?? [],
    flujoPositions: vault?.flujoPositions ?? {},
    needsOnboarding: vault ? needsOnboarding(vault) : false,
    loading,
    saving,
    error,
    reload,
    /** Sustituye todos los datos por una copia (importar). Valida la copia antes. */
    importCopy: (copy: unknown) => {
      const imported = parseVault(copy);
      return apply(() => imported);
    },
    updateFlujoPositions: (positions: FlujoPositions) => apply((v) => ops.updateFlujoPositions(v, positions)),
    updateProfile: (entity: Profile) => apply((v) => ops.updateProfile(v, entity)),
    addAccount: (entity: NewAccount) => {
      const id = newId();
      return apply((v) => ops.addAccount(v, entity, id));
    },
    updateAccount: (id: string, entity: NewAccount) => apply((v) => ops.updateAccount(v, id, entity)),
    removeAccount: (id: string) => apply((v) => ops.removeAccount(v, id)),
    addIncome: (entity: NewIncomeSource) => {
      const id = newId();
      return apply((v) => ops.addIncome(v, entity, id));
    },
    updateIncome: (id: string, entity: NewIncomeSource) => apply((v) => ops.updateIncome(v, id, entity)),
    removeIncome: (id: string) => apply((v) => ops.removeIncome(v, id)),
    addExpense: (entity: NewExpenseItem) => {
      const id = newId();
      return apply((v) => ops.addExpense(v, entity, id));
    },
    updateExpense: (id: string, entity: NewExpenseItem) => apply((v) => ops.updateExpense(v, id, entity)),
    removeExpense: (id: string) => apply((v) => ops.removeExpense(v, id)),
    addDebt: (entity: NewDebt) => {
      const id = newId();
      return apply((v) => ops.addDebt(v, entity, id));
    },
    removeDebt: (id: string) => apply((v) => ops.removeDebt(v, id)),
    addTransfer: (entity: NewTransfer) => {
      const id = newId();
      return apply((v) => ops.addTransfer(v, entity, id));
    },
    updateTransfer: (id: string, entity: NewTransfer) => apply((v) => ops.updateTransfer(v, id, entity)),
    removeTransfer: (id: string) => apply((v) => ops.removeTransfer(v, id)),
    addTracker: (entity: NewSavingsTracker) => {
      const id = newId();
      return apply((v) => ops.addTracker(v, entity, id));
    },
    updateTracker: (id: string, entity: NewSavingsTracker) => apply((v) => ops.updateTracker(v, id, entity)),
    removeTracker: (id: string) => apply((v) => ops.removeTracker(v, id)),
    addProperty: (entity: NewProperty) => {
      const id = newId();
      return apply((v) => ops.addProperty(v, entity, id));
    },
    updateProperty: (id: string, entity: NewProperty) => apply((v) => ops.updateProperty(v, id, entity)),
    removeProperty: (id: string) => apply((v) => ops.removeProperty(v, id)),
  };
}

export type FinancialData = ReturnType<typeof useFinancialData>;
