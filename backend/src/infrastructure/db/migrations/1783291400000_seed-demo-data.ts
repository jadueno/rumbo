import type { ColumnDefinitions } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

/**
 * Sembraba un perfil y datos de ejemplo en las tablas de antes de las cuentas cifradas. Desde el 2026-11-29 cada
 * persona empieza con su bóveda vacía (y esas tablas se borran en 1795950000000), así que ya no siembra nada: en una
 * instalación nueva, esos datos de ejemplo harían creer a la migración que borra las tablas que hay datos sin pasar.
 * Se deja vacía en vez de borrarla porque las instalaciones existentes la tienen apuntada como aplicada.
 */
export async function up(): Promise<void> {}

export async function down(): Promise<void> {}
