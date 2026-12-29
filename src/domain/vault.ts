import { calculateAge } from "./calculations";
import type {
  Account,
  Debt,
  ExpenseItem,
  FinancialProfile,
  FlujoPositions,
  IncomeSource,
  NewAccount,
  NewDebt,
  NewExpenseItem,
  NewIncomeSource,
  NewProperty,
  NewSavingsTracker,
  NewTransfer,
  Profile,
  Property,
  SavingsTracker,
  Transfer,
} from "./types";

/**
 * La bóveda: todos los datos de una persona en un único documento. Vive en el navegador mientras se usa la app y se
 * guarda en el servidor cifrado con una clave que solo tiene ella (ver data/crypto.ts): el servidor nunca la lee. Por
 * eso las reglas que antes aplicaba la API (validar, renombrar o borrar una cuenta en cascada) viven aquí.
 */
export interface VaultData {
  /** Versión del formato, para poder migrarlo si cambia. */
  format: 1;
  profile: Profile;
  accounts: Account[];
  incomes: IncomeSource[];
  expenses: ExpenseItem[];
  debts: Debt[];
  transfers: Transfer[];
  trackers: SavingsTracker[];
  properties: Property[];
  flujoPositions: FlujoPositions;
}

export class VaultError extends Error {}

export function emptyVault(): VaultData {
  return {
    format: 1,
    profile: { name: "", birthDate: "", emergencyFundTargetMonths: 6 },
    accounts: [],
    incomes: [],
    expenses: [],
    debts: [],
    transfers: [],
    trackers: [],
    properties: [],
    flujoPositions: {},
  };
}

/** Sin nombre ni fecha de nacimiento todavía: toca la puesta en marcha. */
export const needsOnboarding = (vault: VaultData) => !vault.profile.name.trim() || !vault.profile.birthDate;

export function financialProfileOf(vault: VaultData): FinancialProfile {
  return {
    age: vault.profile.birthDate ? calculateAge(vault.profile.birthDate) : 0,
    incomes: vault.incomes,
    expenses: vault.expenses,
    transfers: vault.transfers,
    debts: vault.debts,
    emergencyFund: { targetMonths: vault.profile.emergencyFundTargetMonths },
  };
}

// ── Validación ────────────────────────────────────────────────────────────────────────────────────────────────

function nonEmpty(value: string | undefined, field: string): string {
  if (!value || !value.trim()) throw new VaultError(`${field} no puede estar vacío`);
  return value.trim();
}

function amount(value: number, field: string): number {
  if (!Number.isFinite(value) || value < 0) throw new VaultError(`${field} debe ser un número mayor o igual que 0`);
  return value;
}

const BIRTH_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const EXPENSE_GROUPS = ["Fijos", "Variables", "Autónomo"];
const TRACKER_KINDS = ["emergency_fund", "investment"];

function validProfile(profile: Profile): Profile {
  const name = nonEmpty(profile.name, "El nombre");
  if (!BIRTH_DATE.test(profile.birthDate) || Number.isNaN(new Date(profile.birthDate).getTime())) {
    throw new VaultError("La fecha de nacimiento no es válida");
  }
  if (new Date(profile.birthDate).getTime() > Date.now()) throw new VaultError("La fecha de nacimiento no puede ser futura");
  if (!Number.isInteger(profile.emergencyFundTargetMonths) || profile.emergencyFundTargetMonths <= 0) {
    throw new VaultError("El objetivo del fondo de emergencia debe ser un número entero de meses mayor que 0");
  }
  return { ...profile, name };
}

/** Las cuentas se enlazan por nombre. Como en la API de antes, no se exige que exista: los datos antiguos pueden
 * tener gastos de cuentas que ya no están, y no por eso deben dejar de importarse. */
function accountExists(_vault: VaultData, name: string, field: string): string {
  return nonEmpty(name, field);
}

/** El vínculo a una propiedad tiene que ser a una que exista; si no, se quita (como hacía la FK con SET NULL). */
function propertyLink<T extends { propertyId?: string }>(vault: VaultData, entity: T): T {
  if (!entity.propertyId || vault.properties.some((p) => p.id === entity.propertyId)) return entity;
  const { propertyId: _dropped, ...rest } = entity;
  return rest as T;
}

function validIncome(vault: VaultData, entity: NewIncomeSource): NewIncomeSource {
  return propertyLink(vault, {
    ...entity,
    account: accountExists(vault, entity.account, "La cuenta"),
    label: nonEmpty(entity.label, "El concepto"),
    monthlyAmount: amount(entity.monthlyAmount, "El importe mensual"),
  });
}

function validExpense(vault: VaultData, entity: NewExpenseItem): NewExpenseItem {
  if (!EXPENSE_GROUPS.includes(entity.group)) throw new VaultError(`La categoría debe ser una de: ${EXPENSE_GROUPS.join(", ")}`);
  const { yearly, ...rest } = entity;
  return propertyLink(vault, {
    ...rest,
    ...(yearly === true ? { yearly } : {}),
    account: accountExists(vault, entity.account, "La cuenta"),
    label: nonEmpty(entity.label, "El concepto"),
    monthlyAmount: amount(entity.monthlyAmount, "El importe mensual"),
  });
}

function validDebt(entity: NewDebt): NewDebt {
  const debt = { ...entity, name: nonEmpty(entity.name, "El nombre"), dueDate: nonEmpty(entity.dueDate, "La fecha de fin") };
  amount(entity.monthlyPayment, "La cuota mensual");
  if (entity.remainingBalance !== undefined) amount(entity.remainingBalance, "El saldo pendiente");
  return debt;
}

function validTransfer(vault: VaultData, entity: NewTransfer): NewTransfer {
  const fromAccount = accountExists(vault, entity.fromAccount, "La cuenta de origen");
  const toAccount = accountExists(vault, entity.toAccount, "La cuenta de destino");
  if (fromAccount === toAccount) throw new VaultError("El origen y el destino no pueden ser la misma cuenta.");
  return { fromAccount, toAccount, monthlyAmount: amount(entity.monthlyAmount, "El importe mensual") };
}

function validTracker(vault: VaultData, entity: NewSavingsTracker, excludeId?: string): NewSavingsTracker {
  if (!TRACKER_KINDS.includes(entity.kind)) throw new VaultError(`El tipo debe ser uno de: ${TRACKER_KINDS.join(", ")}`);
  const tracker = {
    ...entity,
    name: nonEmpty(entity.name, "El nombre"),
    account: accountExists(vault, entity.account, "La cuenta"),
    initialBalance: amount(entity.initialBalance, "El saldo inicial"),
  };
  if (!MONTH.test(entity.initialBalanceAsOf)) throw new VaultError("El mes de partida no es válido");
  const conflict = vault.trackers.find((t) => t.id !== excludeId && t.account === tracker.account);
  if (conflict) {
    throw new VaultError(
      `La cuenta "${tracker.account}" ya está vinculada a otro seguimiento ("${conflict.name}"). Usa una cuenta distinta para no contar el mismo dinero dos veces.`,
    );
  }
  return tracker;
}

function validProperty(entity: NewProperty): NewProperty {
  return { name: nonEmpty(entity.name, "El nombre de la propiedad"), estimatedValue: amount(entity.estimatedValue, "El valor estimado") };
}

function replace<T extends { id: string }>(list: T[], id: string, next: Omit<T, "id">, what: string): T[] {
  if (!list.some((item) => item.id === id)) throw new VaultError(`${what} ya no existe`);
  return list.map((item) => (item.id === id ? ({ ...next, id } as T) : item));
}

// ── Operaciones ───────────────────────────────────────────────────────────────────────────────────────────────
// Cada una devuelve una bóveda nueva (nunca modifica la que recibe) o lanza VaultError con el motivo para el usuario.

export function updateProfile(vault: VaultData, profile: Profile): VaultData {
  return { ...vault, profile: validProfile(profile) };
}

export function addAccount(vault: VaultData, entity: NewAccount, id: string): VaultData {
  const name = nonEmpty(entity.name, "El nombre de la cuenta");
  if (vault.accounts.some((a) => a.name === name)) throw new VaultError(`Ya tienes una cuenta llamada «${name}»`);
  return { ...vault, accounts: [...vault.accounts, { id, name }] };
}

/** Renombrar una cuenta cambia su nombre también en ingresos, gastos, transferencias y seguimientos. */
export function updateAccount(vault: VaultData, id: string, entity: NewAccount): VaultData {
  const account = vault.accounts.find((a) => a.id === id);
  if (!account) throw new VaultError("La cuenta ya no existe");
  const name = nonEmpty(entity.name, "El nombre de la cuenta");
  if (vault.accounts.some((a) => a.id !== id && a.name === name)) throw new VaultError(`Ya tienes una cuenta llamada «${name}»`);
  const rename = (value: string) => (value === account.name ? name : value);
  return {
    ...vault,
    accounts: vault.accounts.map((a) => (a.id === id ? { id, name } : a)),
    incomes: vault.incomes.map((i) => ({ ...i, account: rename(i.account) })),
    expenses: vault.expenses.map((e) => ({ ...e, account: rename(e.account) })),
    transfers: vault.transfers.map((t) => ({ ...t, fromAccount: rename(t.fromAccount), toAccount: rename(t.toAccount) })),
    trackers: vault.trackers.map((t) => ({ ...t, account: rename(t.account) })),
  };
}

/** Borrar una cuenta borra también sus ingresos, gastos, transferencias y seguimientos. */
export function removeAccount(vault: VaultData, id: string): VaultData {
  const account = vault.accounts.find((a) => a.id === id);
  if (!account) return vault;
  const other = (value: string) => value !== account.name;
  return {
    ...vault,
    accounts: vault.accounts.filter((a) => a.id !== id),
    incomes: vault.incomes.filter((i) => other(i.account)),
    expenses: vault.expenses.filter((e) => other(e.account)),
    transfers: vault.transfers.filter((t) => other(t.fromAccount) && other(t.toAccount)),
    trackers: vault.trackers.filter((t) => other(t.account)),
  };
}

export const addIncome = (vault: VaultData, entity: NewIncomeSource, id: string): VaultData => ({
  ...vault,
  incomes: [...vault.incomes, { ...validIncome(vault, entity), id }],
});
export const updateIncome = (vault: VaultData, id: string, entity: NewIncomeSource): VaultData => ({
  ...vault,
  incomes: replace(vault.incomes, id, validIncome(vault, entity), "El ingreso"),
});
export const removeIncome = (vault: VaultData, id: string): VaultData => ({ ...vault, incomes: vault.incomes.filter((i) => i.id !== id) });

export const addExpense = (vault: VaultData, entity: NewExpenseItem, id: string): VaultData => ({
  ...vault,
  expenses: [...vault.expenses, { ...validExpense(vault, entity), id }],
});
export const updateExpense = (vault: VaultData, id: string, entity: NewExpenseItem): VaultData => ({
  ...vault,
  expenses: replace(vault.expenses, id, validExpense(vault, entity), "El gasto"),
});
export const removeExpense = (vault: VaultData, id: string): VaultData => ({ ...vault, expenses: vault.expenses.filter((e) => e.id !== id) });

export const addDebt = (vault: VaultData, entity: NewDebt, id: string): VaultData => ({ ...vault, debts: [...vault.debts, { ...validDebt(entity), id }] });
export const removeDebt = (vault: VaultData, id: string): VaultData => ({ ...vault, debts: vault.debts.filter((d) => d.id !== id) });

export const addTransfer = (vault: VaultData, entity: NewTransfer, id: string): VaultData => ({
  ...vault,
  transfers: [...vault.transfers, { ...validTransfer(vault, entity), id }],
});
export const updateTransfer = (vault: VaultData, id: string, entity: NewTransfer): VaultData => ({
  ...vault,
  transfers: replace(vault.transfers, id, validTransfer(vault, entity), "La transferencia"),
});
export const removeTransfer = (vault: VaultData, id: string): VaultData => ({ ...vault, transfers: vault.transfers.filter((t) => t.id !== id) });

/** Solo un fondo de emergencia, y cada cuenta en un único seguimiento (si no, se contaría dos veces). */
export function addTracker(vault: VaultData, entity: NewSavingsTracker, id: string): VaultData {
  if (entity.kind === "emergency_fund" && vault.trackers.some((t) => t.kind === "emergency_fund")) {
    throw new VaultError("Ya existe un fondo de emergencia. Bórralo primero si quieres cambiar de cuenta.");
  }
  return { ...vault, trackers: [...vault.trackers, { ...validTracker(vault, entity), id }] };
}
export const updateTracker = (vault: VaultData, id: string, entity: NewSavingsTracker): VaultData => ({
  ...vault,
  trackers: replace(vault.trackers, id, validTracker(vault, entity, id), "El seguimiento"),
});
export const removeTracker = (vault: VaultData, id: string): VaultData => ({ ...vault, trackers: vault.trackers.filter((t) => t.id !== id) });

export const addProperty = (vault: VaultData, entity: NewProperty, id: string): VaultData => ({
  ...vault,
  properties: [...vault.properties, { ...validProperty(entity), id }],
});
export const updateProperty = (vault: VaultData, id: string, entity: NewProperty): VaultData => ({
  ...vault,
  properties: replace(vault.properties, id, validProperty(entity), "La propiedad"),
});

/** Borrar una propiedad quita el vínculo de los ingresos y gastos que la tenían (no los borra). */
export function removeProperty(vault: VaultData, id: string): VaultData {
  const unlink = <T extends { propertyId?: string }>(item: T): T => {
    if (item.propertyId !== id) return item;
    const { propertyId: _dropped, ...rest } = item;
    return rest as T;
  };
  return {
    ...vault,
    properties: vault.properties.filter((p) => p.id !== id),
    incomes: vault.incomes.map(unlink),
    expenses: vault.expenses.map(unlink),
  };
}

export const updateFlujoPositions = (vault: VaultData, positions: FlujoPositions): VaultData => ({ ...vault, flujoPositions: positions });

// ── Importar una copia ────────────────────────────────────────────────────────────────────────────────────────

/**
 * Lee una copia exportada (o la del Rumbo de antes de las cuentas). Comprueba la forma y la pasa por las mismas
 * validaciones que la app, para que una copia rota o manipulada no deje la bóveda en un estado imposible.
 */
export function parseVault(json: unknown): VaultData {
  if (!json || typeof json !== "object") throw new VaultError("El fichero no es una copia de Rumbo");
  const raw = json as Partial<VaultData>;
  if (raw.format !== 1) throw new VaultError("El fichero no es una copia de Rumbo (o es de una versión que no conozco)");
  const lists = ["accounts", "incomes", "expenses", "debts", "transfers", "trackers", "properties"] as const;
  for (const key of lists) if (!Array.isArray(raw[key])) throw new VaultError(`A la copia le falta «${key}»`);
  if (!raw.profile) throw new VaultError("A la copia le falta el perfil");

  let vault: VaultData = { ...emptyVault(), flujoPositions: raw.flujoPositions && typeof raw.flujoPositions === "object" ? raw.flujoPositions : {} };
  if (raw.profile.name || raw.profile.birthDate) vault = updateProfile(vault, raw.profile);
  for (const p of raw.properties!) vault = addProperty(vault, p, p.id);
  for (const a of raw.accounts!) vault = addAccount(vault, a, a.id);
  for (const i of raw.incomes!) vault = addIncome(vault, i, i.id);
  for (const e of raw.expenses!) vault = addExpense(vault, e, e.id);
  for (const d of raw.debts!) vault = addDebt(vault, d, d.id);
  for (const t of raw.transfers!) vault = addTransfer(vault, t, t.id);
  for (const t of raw.trackers!) vault = addTracker(vault, t, t.id);
  return vault;
}
