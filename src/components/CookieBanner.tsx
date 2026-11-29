import { setConsent, type Consent } from "../data/analytics";
import { Button } from "./Button";

/** Aviso de cookies de analítica. Hasta que se decide, Google Analytics no usa cookies (el consentimiento arranca
 * denegado en index.html); Umami cuenta visitas sin cookies igualmente. Rechazar es igual de fácil que aceptar, y se
 * puede cambiar después desde el pie («Cookies»). */
export function CookieBanner({ onDecide }: { onDecide: (consent: Consent) => void }) {
  const decide = (consent: Consent) => {
    setConsent(consent);
    onDecide(consent);
  };
  return (
    <div role="region" aria-label="Aviso de cookies" className="fixed inset-x-0 bottom-24 z-40 px-4 sm:bottom-4">
      <div className="mx-auto max-w-xl rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-1)] p-4 shadow-float">
        <p className="text-sm leading-relaxed text-[var(--text-primary)]">
          Contamos visitas de forma anónima y sin cookies. Si aceptas, además usamos cookies de Google Analytics para entender mejor cómo
          se usa Rumbo. Nada de publicidad, y nunca vemos tus datos financieros.
        </p>
        <div className="mt-3 flex gap-2.5">
          <Button variant="tint" tone="neutral" className="flex-1" onClick={() => decide("rejected")}>
            Rechazar
          </Button>
          <Button tone="ink" className="flex-1" onClick={() => decide("accepted")}>
            Aceptar
          </Button>
        </div>
      </div>
    </div>
  );
}
