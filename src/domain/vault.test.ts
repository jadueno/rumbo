import { describe, expect, it } from "vitest";
import {
  addAccount,
  addExpense,
  addIncome,
  addProperty,
  addTracker,
  addTransfer,
  emptyVault,
  financialProfileOf,
  needsOnboarding,
  parseVault,
  removeAccount,
  removeProperty,
  updateAccount,
  updateTransfer,
  updateProfile,
  updateTracker,
  VaultError,
  type VaultData,
} from "./vault";

function withAccounts(...names: string[]): VaultData {
  return names.reduce((vault, name, i) => addAccount(vault, { name }, `a${i}`), emptyVault());
}

const tracker = { kind: "investment" as const, name: "Indexado", account: "Broker", initialBalance: 1000, initialBalanceAsOf: "2026-11" };

describe("bóveda", () => {
  it("empieza vacía y pide la puesta en marcha hasta tener nombre y fecha de nacimiento", () => {
    const vault = emptyVault();
    expect(needsOnboarding(vault)).toBe(true);
    const ready = updateProfile(vault, { name: " Ana ", birthDate: "1990-05-01", emergencyFundTargetMonths: 6 });
    expect(ready.profile.name).toBe("Ana");
    expect(needsOnboarding(ready)).toBe(false);
    expect(financialProfileOf(ready).age).toBeGreaterThan(30);
    expect(vault.profile.name).toBe("");
  });

  it("valida el perfil como lo hacía la API", () => {
    const vault = emptyVault();
    expect(() => updateProfile(vault, { name: "", birthDate: "1990-05-01", emergencyFundTargetMonths: 6 })).toThrow("El nombre");
    expect(() => updateProfile(vault, { name: "Ana", birthDate: "3000-01-01", emergencyFundTargetMonths: 6 })).toThrow("futura");
    expect(() => updateProfile(vault, { name: "Ana", birthDate: "1990-05-01", emergencyFundTargetMonths: 0 })).toThrow(VaultError);
  });

  it("un gasto anual repartido guarda su marca y sobrevive a guardar y cargar la bóveda; sin marca no se guarda nada", () => {
    let vault = withAccounts("Nómina");
    vault = addExpense(vault, { group: "Fijos", account: "Nómina", label: "IBI", monthlyAmount: 34, yearly: true }, "e1");
    vault = addExpense(vault, { group: "Fijos", account: "Nómina", label: "Luz", monthlyAmount: 100 }, "e2");
    expect(vault.expenses[0]!.yearly).toBe(true);
    expect("yearly" in vault.expenses[1]!).toBe(false);
    expect(parseVault(JSON.parse(JSON.stringify(vault)))).toEqual(vault);
  });

  it("editar una transferencia cambia su importe con las mismas reglas que al crearla", () => {
    let vault = withAccounts("Ahorro", "Corriente");
    vault = addTransfer(vault, { fromAccount: "Ahorro", toAccount: "Corriente", monthlyAmount: 1100 }, "t1");
    vault = updateTransfer(vault, "t1", { fromAccount: "Ahorro", toAccount: "Corriente", monthlyAmount: 1200 });
    expect(vault.transfers).toEqual([{ id: "t1", fromAccount: "Ahorro", toAccount: "Corriente", monthlyAmount: 1200 }]);
    expect(() => updateTransfer(vault, "t1", { fromAccount: "Ahorro", toAccount: "Ahorro", monthlyAmount: 10 })).toThrow("misma cuenta");
  });

  it("renombrar una cuenta la cambia en ingresos, gastos, transferencias y seguimientos", () => {
    let vault = withAccounts("Nómina", "Ahorro", "Broker");
    vault = addIncome(vault, { account: "Nómina", label: "Sueldo", monthlyAmount: 2000 }, "i1");
    vault = addExpense(vault, { group: "Fijos", account: "Nómina", label: "Alquiler", monthlyAmount: 800 }, "e1");
    vault = addTransfer(vault, { fromAccount: "Nómina", toAccount: "Ahorro", monthlyAmount: 300 }, "t1");
    vault = addTracker(vault, { ...tracker, account: "Nómina" }, "s1");
    vault = updateAccount(vault, "a0", { name: "Cuenta principal" });
    expect(vault.incomes[0]!.account).toBe("Cuenta principal");
    expect(vault.expenses[0]!.account).toBe("Cuenta principal");
    expect(vault.transfers[0]).toMatchObject({ fromAccount: "Cuenta principal", toAccount: "Ahorro" });
    expect(vault.trackers[0]!.account).toBe("Cuenta principal");
    expect(() => updateAccount(vault, "a1", { name: "Broker" })).toThrow("Ya tienes una cuenta");
  });

  it("borrar una cuenta borra lo suyo y deja lo demás", () => {
    let vault = withAccounts("Nómina", "Ahorro");
    vault = addIncome(vault, { account: "Nómina", label: "Sueldo", monthlyAmount: 2000 }, "i1");
    vault = addExpense(vault, { group: "Fijos", account: "Ahorro", label: "Seguro", monthlyAmount: 30 }, "e1");
    vault = addTransfer(vault, { fromAccount: "Nómina", toAccount: "Ahorro", monthlyAmount: 300 }, "t1");
    vault = removeAccount(vault, "a0");
    expect(vault.accounts.map((a) => a.name)).toEqual(["Ahorro"]);
    expect(vault.incomes).toEqual([]);
    expect(vault.transfers).toEqual([]);
    expect(vault.expenses).toHaveLength(1);
  });

  it("borrar una propiedad quita el vínculo, sin borrar ingresos ni gastos", () => {
    let vault = addProperty(withAccounts("Nómina"), { name: "Piso", estimatedValue: 150000 }, "p1");
    vault = addIncome(vault, { account: "Nómina", label: "Alquiler cobrado", monthlyAmount: 600, propertyId: "p1" }, "i1");
    vault = removeProperty(vault, "p1");
    expect(vault.incomes[0]).not.toHaveProperty("propertyId");
    expect(vault.incomes).toHaveLength(1);
  });

  it("un solo fondo de emergencia y cada cuenta en un único seguimiento", () => {
    let vault = withAccounts("Colchón", "Broker", "Otra");
    vault = addTracker(vault, { ...tracker, kind: "emergency_fund", name: "Fondo", account: "Colchón" }, "s1");
    expect(() => addTracker(vault, { ...tracker, kind: "emergency_fund", name: "Otro", account: "Otra" }, "s2")).toThrow("Ya existe un fondo");
    vault = addTracker(vault, tracker, "s2");
    expect(() => addTracker(vault, { ...tracker, name: "Repetida" }, "s3")).toThrow("ya está vinculada");
    expect(updateTracker(vault, "s2", { ...tracker, initialBalance: 1500 }).trackers[1]!.initialBalance).toBe(1500);
  });

  it("una transferencia no puede ir a la misma cuenta, y los importes no pueden ser negativos", () => {
    const vault = withAccounts("Nómina");
    expect(() => addTransfer(vault, { fromAccount: "Nómina", toAccount: "Nómina", monthlyAmount: 10 }, "t1")).toThrow("misma cuenta");
    expect(() => addIncome(vault, { account: "Nómina", label: "x", monthlyAmount: -1 }, "i1")).toThrow("mayor o igual que 0");
  });

  it("importa una copia validándola, y rechaza lo que no es una copia de Rumbo", () => {
    let vault = updateProfile(withAccounts("Nómina"), { name: "Ana", birthDate: "1990-05-01", emergencyFundTargetMonths: 6 });
    vault = addIncome(vault, { account: "Nómina", label: "Sueldo", monthlyAmount: 2000 }, "i1");
    expect(parseVault(JSON.parse(JSON.stringify(vault)))).toEqual(vault);
    expect(() => parseVault({ hola: 1 })).toThrow("no es una copia");
    expect(() => parseVault({ ...vault, incomes: [{ ...vault.incomes[0], monthlyAmount: -5 }] })).toThrow(VaultError);
  });
});
