import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

const LEGACY = ["flujo_positions", "savings_trackers", "transfers", "debts", "expenses", "incomes", "properties", "accounts", "profile"];

/**
 * Borra las tablas de antes de las cuentas cifradas (2026-11-29), cuando los datos ya están en una bóveda.
 *
 * Por seguridad no borra nada si esas tablas tienen datos y todavía no hay ninguna bóveda: es una instalación que se
 * actualiza de golpe y aún no ha pasado sus datos. En ese caso falla y explica qué hacer (exportarlos con
 * `npm run export-legacy`, importarlos en una cuenta y volver a migrar).
 */
export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    do $$
    begin
      if to_regclass('public.accounts') is not null
         and exists (select 1 from accounts union all select 1 from incomes union all select 1 from expenses limit 1)
         and not exists (select 1 from vaults) then
        raise exception 'Hay datos en las tablas antiguas y ninguna bóveda todavía. Antes de borrarlas: npm run export-legacy -- copia.json, crea una cuenta en la app, importa la copia y vuelve a migrar.';
      end if;
    end $$;
  `);
  for (const table of LEGACY) pgm.sql(`drop table if exists ${table} cascade`);
}

export async function down(): Promise<void> {
  // No se recrean: los datos están en las bóvedas (y, si hiciera falta, en las copias de seguridad de la base).
  throw new Error("Esta migración no se puede deshacer: las tablas antiguas ya no se usan.");
}
