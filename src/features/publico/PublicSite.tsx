import { Link } from "../../components/Link";
import { usePageMeta } from "../../router";
import { CalculatorPage, CalculatorsIndex } from "./Calculators";
import { CALCULATORS, type CalculatorSlug } from "./calculatorList";
import { Landing } from "./Landing";
import { Privacy, Terms } from "./Legal";
import { ctaClass, PageHeader, PublicLayout } from "./PublicLayout";

/** Las páginas públicas, sin cuenta. Se cargan aparte de la app. */
export function PublicSite({ path, signedIn }: { path: string; signedIn: boolean }) {
  return <PublicLayout signedIn={signedIn}>{page(path)}</PublicLayout>;
}

function page(path: string) {
  if (path === "/") return <Landing />;
  if (path === "/calculadoras") return <CalculatorsIndex />;
  const calculator = CALCULATORS.find((c) => path === `/calculadoras/${c.slug}`);
  if (calculator) return <CalculatorPage slug={calculator.slug as CalculatorSlug} />;
  if (path === "/privacidad") return <Privacy />;
  if (path === "/condiciones") return <Terms />;
  return <NotFound />;
}

function NotFound() {
  usePageMeta("Página no encontrada · Rumbo", "Esta página no existe.");
  return (
    <div className="text-center">
      <PageHeader title="Esta página no existe" intro="Puede que el enlace esté mal o que la página se haya movido." />
      <Link to="/" className={ctaClass}>
        Ir al inicio
      </Link>
    </div>
  );
}
