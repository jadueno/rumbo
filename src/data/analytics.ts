/*
 * Analítica doble, igual que Hybrid Daily:
 * - Umami (stats.jadueno.com, en el VPS propio): sin cookies ni datos personales, recibe SIEMPRE las visitas y los
 *   eventos. Solo ve la dirección de la página (/calculadoras/hipoteca…), nunca nada de lo que hay en la bóveda.
 *   Cuenta solo los cambios de página sin recarga (vigila el historial del navegador), igual que GA4.
 * - Google Analytics vía GTM (mismo contenedor que jadueno.com): solo con consentimiento. Arranca denegado en
 *   index.html; aquí se guarda la elección y se mandan los eventos al dataLayer. En GTM, cada evento necesita un
 *   activador de «Evento personalizado» para llegar a GA.
 */

export type Consent = "accepted" | "rejected";

const CONSENT_KEY = "rumbo:cookie-consent";

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  umami?: { track: (event: string, data?: Record<string, string | number | boolean>) => void };
};

export function getConsent(): Consent | null {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value === "accepted" || value === "rejected" ? value : null;
  } catch {
    return null;
  }
}

export function setConsent(consent: Consent): void {
  try {
    localStorage.setItem(CONSENT_KEY, consent);
  } catch {
    // Sin localStorage la elección dura solo esta visita.
  }
  (window as AnalyticsWindow).gtag?.("consent", "update", { analytics_storage: consent === "accepted" ? "granted" : "denied" });
}

/** Lo que se mide además de las páginas vistas. Nunca datos financieros ni el email. */
export type AnalyticsEvent = "signup" | "login" | "recover" | "import_copy" | "cta_signup";

/** Manda un evento a Umami siempre y al dataLayer de GTM solo con consentimiento. */
export function track(event: AnalyticsEvent, params: Record<string, string | number | boolean> = {}): void {
  const w = window as AnalyticsWindow;
  w.umami?.track(event, params);
  if (getConsent() !== "accepted") return;
  w.dataLayer = w.dataLayer ?? [];
  w.dataLayer.push({ event, ...params });
}
