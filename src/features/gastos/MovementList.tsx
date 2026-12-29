import { useState, type MouseEvent, type ReactNode } from "react";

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
