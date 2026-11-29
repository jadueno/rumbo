import type { ReactNode } from "react";
import { BrandMark } from "../../components/BrandMark";
import { Link } from "../../components/Link";

const navLink = "rounded-full px-3 py-2 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--gridline)]";
export const ctaClass =
  "inline-flex items-center justify-center rounded-full bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-[var(--on-ink)] transition-all hover:brightness-110 active:scale-[0.98]";
export const secondaryCtaClass =
  "inline-flex items-center justify-center rounded-full border border-[var(--border)] px-5 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--gridline)]";

/** Cabecera y pie de las páginas públicas. `signedIn`: en este dispositivo ya hay sesión (enlaza a la app). */
export function PublicLayout({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  return (
    <div className="app-shell flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 py-4">
        <Link to="/" className="flex items-center gap-2.5">
          <BrandMark size="sm" />
          <span className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">Rumbo</span>
        </Link>
        <nav aria-label="Páginas" className="flex items-center gap-1">
          <Link to="/calculadoras" className={`${navLink} hidden sm:inline-flex`}>
            Calculadoras
          </Link>
          {signedIn ? (
            <Link to="/" className={`${ctaClass} !px-4 !py-2`}>
              Abrir mi Rumbo
            </Link>
          ) : (
            <>
              <Link to="/entrar" className={navLink}>
                Entrar
              </Link>
              <Link to="/crear-cuenta" className={`${ctaClass} !px-4 !py-2`}>
                Crear cuenta
              </Link>
            </>
          )}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16">{children}</main>
      <footer className="border-t border-[var(--border)]">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 py-6 text-sm text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>Rumbo · Tus finanzas claras, y solo tuyas.</p>
          <nav aria-label="Legal y ayuda" className="flex flex-wrap gap-4">
            <Link to="/calculadoras" className="hover:underline">
              Calculadoras
            </Link>
            <Link to="/privacidad" className="hover:underline">
              Privacidad
            </Link>
            <Link to="/condiciones" className="hover:underline">
              Condiciones
            </Link>
            <button type="button" className="hover:underline" onClick={() => window.dispatchEvent(new Event("rumbo:cookies"))}>
              Cookies
            </button>
            <a href="https://instagram.com/rumbo.dinero" className="hover:underline" rel="noopener" target="_blank">
              Instagram
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** Título de página con su subtítulo, igual en todas las públicas. */
export function PageHeader({ eyebrow, title, intro }: { eyebrow?: string; title: string; intro?: ReactNode }) {
  return (
    <div className="mx-auto mt-8 mb-8 max-w-2xl text-center">
      {eyebrow && <p className="mb-2 text-xs font-bold tracking-widest text-[var(--series-income)] uppercase">{eyebrow}</p>}
      <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl">{title}</h1>
      {intro && <p className="mt-3 text-base text-[var(--text-secondary)]">{intro}</p>}
    </div>
  );
}
