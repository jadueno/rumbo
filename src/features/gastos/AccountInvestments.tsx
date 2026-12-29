import { estimatedTrackerBalance, formatEUR, formatMonth, type AccountBalance } from "../../domain/calculations";
import type { SavingsTracker } from "../../domain/types";

/**
 * Lo que debería haber en una cuenta con inversiones vinculadas: el mismo cálculo que la pantalla de Ahorro
 * (lo de partida más lo que entra cada mes desde entonces), para comparar con lo que marca el banco.
 */
export function AccountInvestments({
  investments,
  accountBalances,
}: {
  investments: SavingsTracker[];
  accountBalances: AccountBalance[];
}) {
  if (investments.length === 0) return null;
  const total = investments.reduce((sum, t) => sum + estimatedTrackerBalance(t, accountBalances), 0);
  const monthly = accountBalances.find((a) => a.account === investments[0].account)?.balance ?? 0;
  return (
    <p className="mt-2 text-sm text-[var(--text-secondary)]">
      Debería tener: <strong className="font-bold text-[var(--series-violet)]">{formatEUR(total)}</strong>
      {investments.map((t) => (
        <span key={t.id} className="block text-xs text-[var(--text-muted)]">
          {investments.length > 1 ? `${t.name}: partiendo` : "Partiendo"} de {formatEUR(t.initialBalance)} en{" "}
          {formatMonth(t.initialBalanceAsOf)}, {monthly >= 0 ? "+" : ""}
          {formatEUR(monthly)} al mes
        </span>
      ))}
    </p>
  );
}
