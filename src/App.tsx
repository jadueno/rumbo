import { lazy, Suspense, useEffect, useState, type ComponentType, type SVGProps } from "react";
import { useFinancialData } from "./data/useFinancialData";
import { getStoredToken, onUnauthorized } from "./data/auth";
import { logout } from "./data/account";
import { ResumenScreen } from "./features/resumen/ResumenScreen";
import { GastosScreen } from "./features/gastos/GastosScreen";
import { DeudasScreen } from "./features/deudas/DeudasScreen";
import { AhorroScreen } from "./features/ahorro/AhorroScreen";
import { HomeIcon, ExpenseIcon, DebtIcon, SavingsIcon, FlowIcon, ProfileIcon } from "./components/icons";
import { LoadingState } from "./components/LoadingState";
import { BrandMark } from "./components/BrandMark";
import { Modal } from "./components/Modal";
import { AuthScreen, type AuthMode } from "./features/auth/AuthScreen";
import { OnboardingScreen } from "./features/cuenta/OnboardingScreen";
import { AccountSettings } from "./features/cuenta/AccountSettings";
import { navigate, usePath } from "./router";
import { CookieBanner } from "./components/CookieBanner";
import { getConsent } from "./data/analytics";

// Lo que no hace falta al abrir la app se carga aparte: el diagrama de Flujo (@xyflow/react) y las páginas públicas.
const FlujoScreen = lazy(() => import("./features/flujo/FlujoScreen").then((m) => ({ default: m.FlujoScreen })));
const PublicSite = lazy(() => import("./features/publico/PublicSite").then((m) => ({ default: m.PublicSite })));

const AUTH_ROUTES: Record<string, AuthMode> = { "/entrar": "login", "/crear-cuenta": "register", "/recuperar": "recover" };

/**
 * Rumbo: en «/» la app si hay sesión en este dispositivo, o la página de inicio si no. Entrar, crear la cuenta y
 * recuperarla tienen su dirección; el resto de direcciones son páginas públicas (calculadoras, privacidad…).
 */
export default function App() {
  return (
    <>
      <Routes />
      <ConsentBanner />
    </>
  );
}

/** El aviso de cookies, hasta que se decide. «Cookies» en el pie lo vuelve a abrir (evento `rumbo:cookies`). */
function ConsentBanner() {
  const [open, setOpen] = useState(() => getConsent() === null);
  useEffect(() => {
    const reopen = () => setOpen(true);
    window.addEventListener("rumbo:cookies", reopen);
    return () => window.removeEventListener("rumbo:cookies", reopen);
  }, []);
  return open ? <CookieBanner onDecide={() => setOpen(false)} /> : null;
}

function Routes() {
  const path = usePath();
  const [signedIn, setSignedIn] = useState(() => !!getStoredToken());

  useEffect(() => {
    onUnauthorized(() => {
      void logout();
      setSignedIn(false);
    });
    return () => onUnauthorized(null);
  }, []);

  const authMode = AUTH_ROUTES[path];
  if (authMode) {
    return (
      <AuthScreen
        key={authMode}
        initialMode={authMode}
        onAuthenticated={() => {
          setSignedIn(true);
          navigate("/");
        }}
      />
    );
  }

  if (path === "/" && signedIn) return <FinanceApp onSignedOut={() => setSignedIn(false)} />;

  return (
    <Suspense fallback={<LoadingState />}>
      <PublicSite path={path} signedIn={signedIn} />
    </Suspense>
  );
}

// "Perfil" no es una sección de navegación: vive como un botón/modal dentro de "Resumen". "Tu cuenta" (copias,
// contraseña, cerrar sesión) tampoco: es el botón del final de la navegación.
type Section = "resumen" | "gastos" | "deudas" | "ahorro" | "flujo";

const sections: { id: Section; label: string; shortLabel: string; icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: "resumen", label: "Resumen", shortLabel: "Resumen", icon: HomeIcon },
  { id: "gastos", label: "Ingresos y Gastos", shortLabel: "Gastos", icon: ExpenseIcon },
  { id: "deudas", label: "Deudas", shortLabel: "Deudas", icon: DebtIcon },
  { id: "ahorro", label: "Ahorro", shortLabel: "Ahorro", icon: SavingsIcon },
  { id: "flujo", label: "Flujo de cuentas", shortLabel: "Flujo", icon: FlowIcon },
];

const navButton =
  "flex items-center gap-2.5 rounded-full px-4 py-2.5 text-left text-sm font-semibold whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--series-income)]";
const mobileNavButton =
  "flex flex-1 flex-col items-center gap-0.5 rounded-full px-0.5 py-1.5 text-[10px] font-semibold whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--series-income)]";

function FinanceApp({ onSignedOut }: { onSignedOut: () => void }) {
  const [section, setSection] = useState<Section>("resumen");
  const [accountOpen, setAccountOpen] = useState(false);
  const data = useFinancialData();

  if (data.loading && !data.vault) return <LoadingState />;
  if (data.vault && data.needsOnboarding) return <OnboardingScreen data={data} />;

  return (
    <div className="app-shell flex min-h-screen flex-col sm:flex-row">
      {/* Navegación de escritorio */}
      <nav
        aria-label="Secciones de la app"
        className="hidden shrink-0 flex-col gap-1 border-r border-[var(--border)] bg-[var(--surface-1)] p-4 sm:sticky sm:top-0 sm:flex sm:h-screen sm:w-60"
      >
        <div className="mb-4 flex items-center gap-2.5 px-2">
          <BrandMark />
          <p className="text-sm leading-tight font-bold text-[var(--text-primary)]">Rumbo</p>
        </div>
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            aria-current={section === s.id ? "page" : undefined}
            className={`${navButton} ${section === s.id ? "bg-[var(--ink)] text-[var(--on-ink)]" : "text-[var(--text-secondary)] hover:bg-[var(--gridline)]"}`}
          >
            <s.icon className="size-5 shrink-0" />
            {s.label}
          </button>
        ))}
        <div className="mt-auto flex flex-col gap-1">
          <p className="px-4 text-xs text-[var(--text-muted)]" aria-live="polite">
            {data.saving ? "Guardando cifrado…" : "Guardado y cifrado"}
          </p>
          <button type="button" onClick={() => setAccountOpen(true)} className={`${navButton} text-[var(--text-secondary)] hover:bg-[var(--gridline)]`}>
            <ProfileIcon className="size-5 shrink-0" />
            Tu cuenta
          </button>
        </div>
      </nav>

      <main className="relative flex-1 p-4 pb-36 sm:p-8 sm:pb-12">
        <div className="mx-auto max-w-6xl">
          {data.error && (
            <div
              role="alert"
              className="mb-4 rounded-[1.75rem] border p-4 text-sm shadow-card"
              style={{
                borderColor: "var(--status-critical)",
                color: "var(--status-critical)",
                backgroundColor: "color-mix(in srgb, var(--status-critical) 8%, var(--surface-1))",
              }}
            >
              {data.error}
            </div>
          )}
          {data.profile && (
            <>
              {section === "resumen" && (
                <ResumenScreen
                  profile={data.profile}
                  accounts={data.accounts}
                  trackers={data.trackers}
                  properties={data.properties}
                  rawProfile={data.rawProfile}
                  onUpdateProfile={data.updateProfile}
                  onStart={() => setSection("gastos")}
                />
              )}
              {section === "gastos" && (
                <GastosScreen
                  profile={data.profile}
                  accounts={data.accounts}
                  properties={data.properties}
                  trackers={data.trackers}
                  onAddTracker={data.addTracker}
                  onAddAccount={data.addAccount}
                  onUpdateAccount={data.updateAccount}
                  onRemoveAccount={data.removeAccount}
                  onAddIncome={data.addIncome}
                  onUpdateIncome={data.updateIncome}
                  onRemoveIncome={data.removeIncome}
                  onAddExpense={data.addExpense}
                  onUpdateExpense={data.updateExpense}
                  onRemoveExpense={data.removeExpense}
                  onAddTransfer={data.addTransfer}
                  onUpdateTransfer={data.updateTransfer}
                  onRemoveTransfer={data.removeTransfer}
                />
              )}
              {section === "deudas" && <DeudasScreen profile={data.profile} onAddDebt={data.addDebt} onRemoveDebt={data.removeDebt} />}
              {section === "ahorro" && (
                <AhorroScreen
                  profile={data.profile}
                  accounts={data.accounts}
                  trackers={data.trackers}
                  properties={data.properties}
                  onAddTracker={data.addTracker}
                  onUpdateTracker={data.updateTracker}
                  onRemoveTracker={data.removeTracker}
                  onAddProperty={data.addProperty}
                  onUpdateProperty={data.updateProperty}
                  onRemoveProperty={data.removeProperty}
                />
              )}
              {section === "flujo" && (
                <Suspense fallback={<LoadingState />}>
                  <FlujoScreen
                    profile={data.profile}
                    accounts={data.accounts}
                    flujoPositions={data.flujoPositions}
                    onUpdateFlujoPositions={data.updateFlujoPositions}
                  />
                </Suspense>
              )}
            </>
          )}
        </div>
      </main>

      {/* Navegación inferior en móvil */}
      <nav aria-label="Secciones de la app" className="fixed inset-x-0 bottom-0 z-10 pb-[env(safe-area-inset-bottom)] sm:hidden">
        <div className="mx-2 mb-3 flex justify-around rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-1)]/90 px-0.5 py-1.5 shadow-float backdrop-blur-md">
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              aria-current={section === s.id ? "page" : undefined}
              className={`${mobileNavButton} ${section === s.id ? "bg-[var(--ink)] text-[var(--on-ink)]" : "text-[var(--text-muted)]"}`}
            >
              <s.icon className="size-5 shrink-0" />
              <span className="leading-tight">{s.shortLabel}</span>
            </button>
          ))}
          <button type="button" onClick={() => setAccountOpen(true)} aria-label="Tu cuenta" className={`${mobileNavButton} text-[var(--text-muted)]`}>
            <ProfileIcon className="size-5 shrink-0" />
            <span className="leading-tight">Cuenta</span>
          </button>
        </div>
      </nav>

      {accountOpen && (
        <Modal title="Tu cuenta" onClose={() => setAccountOpen(false)}>
          <AccountSettings data={data} onSignedOut={onSignedOut} />
        </Modal>
      )}
    </div>
  );
}
