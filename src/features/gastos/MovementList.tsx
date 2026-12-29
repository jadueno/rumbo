import { useState, type MouseEvent, type ReactNode } from "react";
import { focusRing } from "../../components/Field";
import type { Property } from "../../domain/types";

/** Lista de movimientos de una cuenta: filas alternas para seguir con la vista qué importe va con qué concepto. */
export function MovementList({ className = "mt-3", children }: { className?: string; children: ReactNode }) {
  return (
    <ul className={`${className} flex flex-col border-t border-[var(--gridline)] pt-3 text-sm`}>{children}</ul>
  );
}

/**
 * Una fila de movimiento. Al tocarla se queda marcada (y se desmarca con otro toque) para ir revisando una a una;
 * los botones de dentro siguen funcionando sin marcarla. La marca es solo visual y no se guarda.
 */
export function MovementRow({ children }: { children: ReactNode }) {
  const [marked, setMarked] = useState(false);
  function toggle(event: MouseEvent<HTMLLIElement>) {
    if ((event.target as HTMLElement).closest("button, a, input")) return;
    setMarked((m) => !m);
  }
  return (
    <li
      onClick={toggle}
      data-marked={marked || undefined}
      className={`-mx-2 flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 transition-colors ${
        marked
          ? "bg-[color-mix(in_srgb,var(--accent-yellow)_16%,transparent)] shadow-[inset_3px_0_0_var(--accent-yellow)]"
          : "odd:bg-[color-mix(in_srgb,var(--text-primary)_4%,transparent)] hover:bg-[var(--gridline)]"
      }`}
    >
      {children}
    </li>
  );
}

/** Prioriza el nombre real de la propiedad vinculada (propertyId); si no hay vínculo, cae a la nota libre. */
export function PropertyTag({
  propertyId,
  note,
  properties,
}: {
  propertyId?: string;
  note?: string;
  properties: Property[];
}) {
  const linkedName = propertyId ? properties.find((p) => p.id === propertyId)?.name : undefined;
  const text = linkedName ?? note;
  if (!text) return null;
  return <span className="ml-2 text-xs text-[var(--text-muted)]">({text})</span>;
}

export function EditButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`rounded-lg px-1.5 py-1 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--text-primary)] ${focusRing}`}
    >
      Editar
    </button>
  );
}

export function DeleteButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`flex size-6 items-center justify-center rounded-lg text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--gridline)] hover:text-[var(--status-critical)] ${focusRing}`}
    >
      ×
    </button>
  );
}

/** Marca un gasto anual repartido por meses: cuenta para la reserva de la cuenta. */
export function YearlyTag() {
  return (
    <span className="ml-2 rounded-full border border-[color-mix(in_srgb,var(--series-savings)_45%,transparent)] px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-[var(--series-savings)]">
      Anual
    </span>
  );
}
