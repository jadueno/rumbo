export interface Account {
  id: string;
  name: string;
}

export type NewAccount = Omit<Account, "id">;

export interface IncomeSource {
  id: string;
  account: string;
  label: string;
  monthlyAmount: number;
  /** Nota libre, sin relación con `Property` (a diferencia de `propertyId`). */
  property?: string;
  /** Vínculo real a una `Property.id` — se limpia solo si esa propiedad se borra. */
  propertyId?: string;
}

export type NewIncomeSource = Omit<IncomeSource, "id">;

export type ExpenseGroup = "Fijos" | "Variables" | "Autónomo";

export interface ExpenseItem {
  id: string;
  group: ExpenseGroup;
  account: string;
  /** Nota libre, sin relación con `Property` (a diferencia de `propertyId`). */
  property?: string;
  /** Vínculo real a una `Property.id` — se limpia solo si esa propiedad se borra. */
  propertyId?: string;
  label: string;
  monthlyAmount: number;
  /**
   * Pago de una o varias veces al año (seguros, IBI…) apuntado como su parte de cada mes. Su total anual es la
   * reserva de la cuenta: el dinero que debe quedar siempre en ella para cuando llegue el cargo.
   */
  yearly?: true;
}

export type NewExpenseItem = Omit<ExpenseItem, "id">;

export interface Transfer {
  id: string;
  fromAccount: string;
  toAccount: string;
  monthlyAmount: number;
}

export type NewTransfer = Omit<Transfer, "id">;

export type TrackerKind = "emergency_fund" | "investment";

export interface SavingsTracker {
  id: string;
  kind: TrackerKind;
  name: string;
  account: string;
  initialBalance: number;
  /** Mes al que corresponde initialBalance, formato "YYYY-MM". */
  initialBalanceAsOf: string;
}

export type NewSavingsTracker = Omit<SavingsTracker, "id">;

export interface Debt {
  id: string;
  name: string;
  monthlyPayment: number;
  dueDate: string;
  /** Saldo pendiente conocido en el mes `balanceAsOf` (no se actualiza solo). */
  remainingBalance?: number;
  /** Mes al que corresponde `remainingBalance`, formato "YYYY-MM". */
  balanceAsOf?: string;
}

export type NewDebt = Omit<Debt, "id">;

export interface EmergencyFund {
  targetMonths: number;
}

export interface Property {
  id: string;
  name: string;
  /** Valor estimado de mercado, no un cálculo automático. */
  estimatedValue: number;
}

export type NewProperty = Omit<Property, "id">;

/** Singleton: siempre hay exactamente un perfil (sin id expuesto a la API). */
export interface Profile {
  name: string;
  /** Formato "YYYY-MM-DD". */
  birthDate: string;
  emergencyFundTargetMonths: number;
}

/** Singleton: posiciones que el usuario ha arrastrado en el diagrama de "Flujo de
 * cuentas", indexadas por id de nodo (p. ej. "account-BBVA", "income-<uuid>"). */
export type FlujoPositions = Record<string, { x: number; y: number }>;

export interface FinancialProfile {
  age: number;
  incomes: IncomeSource[];
  expenses: ExpenseItem[];
  transfers: Transfer[];
  debts: Debt[];
  emergencyFund: EmergencyFund;
}
