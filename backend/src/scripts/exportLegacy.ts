import "dotenv/config";
import { writeFileSync } from "node:fs";
import { pool } from "../infrastructure/db/pool.js";

/**
 * Saca los datos del Rumbo de antes de las cuentas (las tablas accounts, incomes, expenses…) a un fichero con el
 * formato de la bóveda, para importarlo desde la app («Importar una copia») ya con cuenta. Se usa una vez por
 * instalación: `npm run export-legacy -- copia.json`. El fichero queda SIN cifrar: guárdalo bien y bórralo al importar.
 */
async function main() {
  const out = process.argv[2];
  if (!out) throw new Error("Uso: npm run export-legacy -- <fichero.json>");
  const q = async <T>(sql: string) => (await pool.query<T & Record<string, unknown>>(sql)).rows;
  const num = (value: unknown) => Number(value);
  const optional = (value: unknown) => (value === null || value === undefined || value === "" ? undefined : value);
  const clean = <T extends object>(row: T) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as T;

  const [profile] = await q<{ name: string; birth_date: string; emergency_fund_target_months: number }>("select * from profile limit 1");
  const [flujo] = await q<{ positions: Record<string, { x: number; y: number }> }>("select positions from flujo_positions limit 1");

  const vault = {
    format: 1,
    profile: profile
      ? { name: profile.name, birthDate: profile.birth_date, emergencyFundTargetMonths: profile.emergency_fund_target_months }
      : { name: "", birthDate: "", emergencyFundTargetMonths: 6 },
    properties: (await q<{ id: string; name: string; estimated_value: string }>("select * from properties order by created_at")).map((r) => ({
      id: r.id,
      name: r.name,
      estimatedValue: num(r.estimated_value),
    })),
    accounts: (await q<{ id: string; name: string }>("select * from accounts order by created_at")).map((r) => ({ id: r.id, name: r.name })),
    incomes: (await q<{ id: string; account: string; label: string; monthly_amount: string; property: string; property_id: string }>(
      "select * from incomes order by created_at",
    )).map((r) => clean({ id: r.id, account: r.account, label: r.label, monthlyAmount: num(r.monthly_amount), property: optional(r.property) as string | undefined, propertyId: optional(r.property_id) as string | undefined })),
    expenses: (await q<{ id: string; category: string; account: string; label: string; monthly_amount: string; property: string; property_id: string }>(
      "select * from expenses order by created_at",
    )).map((r) => clean({ id: r.id, group: r.category, account: r.account, label: r.label, monthlyAmount: num(r.monthly_amount), property: optional(r.property) as string | undefined, propertyId: optional(r.property_id) as string | undefined })),
    debts: (await q<{ id: string; name: string; monthly_payment: string; due_date: string; remaining_balance: string | null; balance_as_of: string | null }>(
      "select * from debts order by created_at",
    )).map((r) => clean({ id: r.id, name: r.name, monthlyPayment: num(r.monthly_payment), dueDate: r.due_date, remainingBalance: r.remaining_balance === null ? undefined : num(r.remaining_balance), balanceAsOf: optional(r.balance_as_of) as string | undefined })),
    transfers: (await q<{ id: string; from_account: string; to_account: string; monthly_amount: string }>("select * from transfers order by created_at")).map((r) => ({
      id: r.id,
      fromAccount: r.from_account,
      toAccount: r.to_account,
      monthlyAmount: num(r.monthly_amount),
    })),
    trackers: (await q<{ id: string; kind: string; name: string; account: string; initial_balance: string; initial_balance_as_of: string }>(
      "select * from savings_trackers order by created_at",
    )).map((r) => ({ id: r.id, kind: r.kind, name: r.name, account: r.account, initialBalance: num(r.initial_balance), initialBalanceAsOf: r.initial_balance_as_of })),
    flujoPositions: flujo?.positions ?? {},
  };

  writeFileSync(out, JSON.stringify(vault, null, 2), { mode: 0o600 });
  const count = (key: keyof typeof vault) => (Array.isArray(vault[key]) ? (vault[key] as unknown[]).length : 0);
  console.log(`Copia escrita en ${out}: ${count("accounts")} cuentas, ${count("incomes")} ingresos, ${count("expenses")} gastos, ${count("debts")} deudas.`);
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
