import { formatEUR } from "../../domain/calculations";

/** Etiqueta junto al nombre de la cuenta donde se guarda el fondo de emergencia. */
export function EmergencyFundTag() {
  return (
    <span className="rounded-full border border-[color-mix(in_srgb,var(--series-savings)_45%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--series-savings)]">
      Fondo de emergencia
    </span>
  );
}

/**
 * Lo que debería haber guardado en la cuenta del fondo de emergencia: los meses de gastos del objetivo y, si la
 * cuenta tiene pagos anuales, su reserva encima (es otro dinero que tampoco se puede tocar).
 */
export function EmergencyFundGoal({
  months,
  monthlyExpenses,
  reserve,
}: {
  months: number;
  monthlyExpenses: number;
  reserve: number;
}) {
  const fund = months * monthlyExpenses;
  return (
    <p className="mt-2 text-sm text-[var(--text-secondary)]">
      Debería tener guardado:{" "}
      <strong className="font-bold text-[var(--series-savings)]">{formatEUR(fund + reserve)}</strong>
      <span className="block text-xs text-[var(--text-muted)]">
        {months} {months === 1 ? "mes" : "meses"} de tus gastos ({formatEUR(monthlyExpenses)} al mes) ={" "}
        {formatEUR(fund)}
        {reserve > 0 && `, más la reserva de esta cuenta (${formatEUR(reserve)})`}. Los meses se cambian en tu perfil.
      </span>
    </p>
  );
}
