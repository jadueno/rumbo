import { useState, type ReactNode } from "react";
import { APPLIANCE_PRESETS, applianceCost, compoundInterest, emergencyFund, mortgage } from "../../domain/calculators";
import { formatEUR } from "../../domain/calculations";
import { Field, inputClass } from "../../components/Field";
import { Link } from "../../components/Link";
import { usePageMeta } from "../../router";
import { CALCULATORS, type CalculatorSlug } from "./calculatorList";
import { ctaClass, PageHeader } from "./PublicLayout";

/** Euros con céntimos: en una cuota o una factura, los céntimos importan. */
const eur = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const pct = (n: number) => `${(n * 100).toLocaleString("es-ES", { maximumFractionDigits: 1 })} %`;

export function CalculatorsIndex() {
  usePageMeta("Calculadoras de finanzas personales · Rumbo", "Calculadoras gratis de hipoteca, interés compuesto, fondo de emergencia y consumo de electrodomésticos, sin registrarte.");
  return (
    <>
      <PageHeader eyebrow="Gratis y sin cuenta" title="Calculadoras" intro="Haz la cuenta con tus números. Nada de lo que escribes sale de tu navegador." />
      <div className="grid gap-4 sm:grid-cols-2">
        {CALCULATORS.map((c) => (
          <Link
            key={c.slug}
            to={`/calculadoras/${c.slug}`}
            className="rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-1)] p-6 shadow-card transition-transform hover:-translate-y-0.5"
          >
            <h2 className="font-bold text-[var(--text-primary)]">{c.title}</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{c.summary}</p>
          </Link>
        ))}
      </div>
    </>
  );
}

const PAGES: Record<CalculatorSlug, () => ReactNode> = {
  hipoteca: MortgageCalculator,
  "interes-compuesto": CompoundCalculator,
  "fondo-de-emergencia": EmergencyCalculator,
  "consumo-electrodomesticos": ApplianceCalculator,
};

export function CalculatorPage({ slug }: { slug: CalculatorSlug }) {
  const meta = CALCULATORS.find((c) => c.slug === slug)!;
  usePageMeta(`${meta.title} · Rumbo`, meta.description);
  const Calculator = PAGES[slug];
  return (
    <>
      <PageHeader eyebrow="Calculadora" title={meta.title} intro={meta.summary} />
      <Calculator />
      <section className="mx-auto mt-12 max-w-2xl rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-1)] p-6 text-center shadow-card">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">¿Y con todos tus números juntos?</h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Rumbo junta tus ingresos, gastos, deudas y ahorro, te da una nota de tu salud financiera y te dice qué mirar primero. Gratis, y con
          tus datos cifrados: ni nosotros podemos verlos.
        </p>
        <Link to="/crear-cuenta" className={`${ctaClass} mt-4`}>
          Crear mi cuenta gratis
        </Link>
      </section>
      <p className="mt-6 text-center text-sm">
        <Link to="/calculadoras" className="text-[var(--text-secondary)] underline underline-offset-2">
          Ver todas las calculadoras
        </Link>
      </p>
    </>
  );
}

// ── Piezas comunes ────────────────────────────────────────────────────────────────────────────────────────────

function NumberField({ label, value, onChange, step = "any", suffix }: { label: string; value: number; onChange: (v: number) => void; step?: string; suffix?: string }) {
  return (
    <Field label={suffix ? `${label} (${suffix})` : label}>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        className={inputClass}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
      />
    </Field>
  );
}

function Layout({ inputs, results, explanation }: { inputs: ReactNode; results: ReactNode; explanation: ReactNode }) {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-4 rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-1)] p-6 shadow-card">{inputs}</div>
        <div className="flex flex-col gap-3 rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-1)] p-6 shadow-card" aria-live="polite">
          {results}
        </div>
      </div>
      <article className="mx-auto mt-10 flex max-w-2xl flex-col gap-3 text-[var(--text-secondary)] [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[var(--text-primary)]">
        {explanation}
      </article>
    </>
  );
}

function Big({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div>
      <p className="text-sm text-[var(--text-muted)]">{label}</p>
      <p className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">{value}</p>
      {note && <p className="text-sm text-[var(--text-secondary)]">{note}</p>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex justify-between gap-4 border-t border-[var(--gridline)] pt-2 text-sm">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <span className="font-semibold text-[var(--text-primary)]">{value}</span>
    </p>
  );
}

// ── Hipoteca ──────────────────────────────────────────────────────────────────────────────────────────────────

function MortgageCalculator() {
  const [price, setPrice] = useState(200_000);
  const [savings, setSavings] = useState(50_000);
  const [rate, setRate] = useState(3);
  const [years, setYears] = useState(25);
  const [income, setIncome] = useState(2500);
  const principal = Math.max(0, price - savings);
  const result = mortgage(principal, rate, years, income);
  const financed = price > 0 ? principal / price : 0;
  return (
    <Layout
      inputs={
        <>
          <NumberField label="Precio de la vivienda" suffix="€" value={price} onChange={setPrice} />
          <NumberField label="Lo que pones tú" suffix="€" value={savings} onChange={setSavings} />
          <NumberField label="Tipo de interés (TIN)" suffix="% anual" value={rate} onChange={setRate} step="0.05" />
          <NumberField label="Plazo" suffix="años" value={years} onChange={setYears} step="1" />
          <NumberField label="Ingresos netos de casa" suffix="€ al mes" value={income} onChange={setIncome} />
        </>
      }
      results={
        <>
          <Big label="Cuota mensual" value={eur(result.monthlyPayment)} note={`Para un préstamo de ${formatEUR(principal)}`} />
          <Row label="Intereses en total" value={formatEUR(result.totalInterest)} />
          <Row label="Pagarás en total" value={formatEUR(result.totalPaid)} />
          <Row label="Parte del precio que financias" value={pct(financed)} />
          {result.effortRate !== undefined && <Row label="De tus ingresos se va en la cuota" value={pct(result.effortRate)} />}
          {result.effortRate !== undefined && result.effortRate > 0.35 && (
            <p className="text-sm text-[var(--status-critical)]">Pasa del 35 % de tus ingresos: muchos bancos no la concederán, y te dejaría poco margen.</p>
          )}
          {financed > 0.8 && (
            <p className="text-sm text-[var(--status-critical)]">Financias más del 80 %: lo habitual es que el banco preste hasta el 80 % del valor de tasación.</p>
          )}
          <p className="text-xs text-[var(--text-muted)]">Además del precio, cuenta con los impuestos y gastos de la compra (en vivienda usada, el ITP: normalmente entre un 6 y un 10 % según la comunidad autónoma, con tipos reducidos en algunos casos).</p>
        </>
      }
      explanation={
        <>
          <h2>Cómo se calcula la cuota</h2>
          <p>
            Casi todas las hipotecas en España usan el sistema francés: pagas la misma cuota cada mes, pero al principio casi toda es
            interés y al final casi toda es capital. Por eso, adelantar dinero en los primeros años ahorra mucho más que hacerlo al final.
          </p>
          <h2>Cuánto puedes pedir</h2>
          <p>
            Los bancos suelen financiar hasta el 80 % del valor de tasación y pedir que la cuota no pase del 30-35 % de los ingresos netos.
            El 20 % restante, más los impuestos y gastos de compra, lo pones tú: por eso hacen falta ahorros de alrededor del 30 % del
            precio.
          </p>
          <h2>Tipo fijo o variable</h2>
          <p>
            Esta calculadora supone un tipo que no cambia. En una hipoteca variable la cuota se revisa con el Euríbor, normalmente cada
            seis meses o cada año: prueba a subir el tipo un par de puntos para ver cómo te afectaría.
          </p>
        </>
      }
    />
  );
}

// ── Interés compuesto ─────────────────────────────────────────────────────────────────────────────────────────

function CompoundCalculator() {
  const [initial, setInitial] = useState(1000);
  const [monthly, setMonthly] = useState(200);
  const [rate, setRate] = useState(5);
  const [years, setYears] = useState(20);
  const series = compoundInterest(initial, monthly, rate, Math.min(60, years));
  const last = series[series.length - 1]!;
  const max = Math.max(...series.map((s) => s.balance), 1);
  return (
    <Layout
      inputs={
        <>
          <NumberField label="Lo que tienes ahora" suffix="€" value={initial} onChange={setInitial} />
          <NumberField label="Lo que aportas cada mes" suffix="€" value={monthly} onChange={setMonthly} />
          <NumberField label="Rentabilidad anual" suffix="%" value={rate} onChange={setRate} step="0.5" />
          <NumberField label="Años" value={years} onChange={setYears} step="1" />
        </>
      }
      results={
        <>
          <Big label={`Tendrías dentro de ${last.year} años`} value={formatEUR(last.balance)} />
          <Row label="Lo que habrás aportado" value={formatEUR(last.contributed)} />
          <Row label="Lo que habrá puesto la rentabilidad" value={formatEUR(last.balance - last.contributed)} />
          <div className="mt-2 flex h-32 items-end gap-0.5" aria-hidden="true">
            {series.slice(1).map((s) => (
              <div key={s.year} className="flex flex-1 flex-col justify-end" title={`Año ${s.year}: ${formatEUR(s.balance)}`}>
                <div style={{ height: `${((s.balance - s.contributed) / max) * 128}px` }} className="rounded-t-sm bg-[var(--series-savings)]" />
                <div style={{ height: `${(s.contributed / max) * 128}px` }} className="bg-[var(--series-income)]" />
              </div>
            ))}
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Azul, lo que aportas; verde, lo que pone la rentabilidad. La rentabilidad no está garantizada y no se descuentan comisiones ni
            impuestos.
          </p>
        </>
      }
      explanation={
        <>
          <h2>Qué es el interés compuesto</h2>
          <p>
            Es ganar rentabilidad también sobre la rentabilidad ya ganada. El primer año solo crece lo que pones; con los años, la parte que
            pone la rentabilidad crece cada vez más rápido. Por eso el tiempo pesa más que la cantidad: empezar diez años antes con poco
            suele dar más que empezar tarde con mucho.
          </p>
          <h2>Qué rentabilidad poner</h2>
          <p>
            Depende de en qué esté el dinero. Una cuenta remunerada da poco, pero sin riesgo; la bolsa ha dado más a largo plazo, pero con
            años de caídas. Prueba con varias para ver la diferencia, sin tomarla como una promesa: esto es un cálculo, no un consejo de
            inversión.
          </p>
        </>
      }
    />
  );
}

// ── Fondo de emergencia ───────────────────────────────────────────────────────────────────────────────────────

function EmergencyCalculator() {
  const [essentials, setEssentials] = useState(1500);
  const [months, setMonths] = useState(6);
  const [saved, setSaved] = useState(2000);
  const [saving, setSaving] = useState(300);
  const result = emergencyFund(essentials, months, saved, saving);
  return (
    <Layout
      inputs={
        <>
          <NumberField label="Gastos imprescindibles al mes" suffix="€" value={essentials} onChange={setEssentials} />
          <NumberField label="Meses de colchón" value={months} onChange={setMonths} step="1" />
          <NumberField label="Lo que ya tienes apartado" suffix="€" value={saved} onChange={setSaved} />
          <NumberField label="Lo que puedes apartar al mes" suffix="€" value={saving} onChange={setSaving} />
        </>
      }
      results={
        <>
          <Big label="Tu fondo de emergencia" value={formatEUR(result.target)} note={`${months} meses de gastos imprescindibles`} />
          <Row label="Te falta" value={formatEUR(result.missing)} />
          <Row
            label="Lo completas en"
            value={result.monthsToGoal === null ? "Sin ahorro mensual, nunca" : result.monthsToGoal === 0 ? "Ya lo tienes" : `${result.monthsToGoal} meses`}
          />
        </>
      }
      explanation={
        <>
          <h2>Para qué sirve</h2>
          <p>
            Es el dinero para lo que no se espera: una avería, una baja, quedarte sin trabajo. Con él no tienes que tirar de la tarjeta de
            crédito ni vender inversiones en mal momento. Por eso va en una cuenta aparte, disponible al momento y sin riesgo.
          </p>
          <h2>Cuántos meses</h2>
          <p>
            Lo habitual es de 3 a 6 meses de gastos imprescindibles (vivienda, comida, suministros, seguros, deudas). Más cerca de 6 si tus
            ingresos son variables, eres autónomo o eres el único sueldo de casa; más cerca de 3 si tienes un trabajo estable y dos sueldos.
          </p>
        </>
      }
    />
  );
}

// ── Electrodomésticos ─────────────────────────────────────────────────────────────────────────────────────────

function ApplianceCalculator() {
  const [watts, setWatts] = useState(APPLIANCE_PRESETS[1]!.watts);
  const [hours, setHours] = useState(APPLIANCE_PRESETS[1]!.hoursPerDay);
  const [days, setDays] = useState(30);
  const [price, setPrice] = useState(0.15);
  const result = applianceCost(watts, hours, days, price);
  return (
    <Layout
      inputs={
        <>
          <Field label="Elige un aparato (o pon sus datos abajo)">
            <select
              className={inputClass}
              defaultValue={1}
              onChange={(e) => {
                const preset = APPLIANCE_PRESETS[Number(e.target.value)]!;
                setWatts(preset.watts);
                setHours(preset.hoursPerDay);
              }}
            >
              {APPLIANCE_PRESETS.map((p, i) => (
                <option key={p.name} value={i}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <NumberField label="Potencia" suffix="W" value={watts} onChange={setWatts} />
          <NumberField label="Horas de uso al día" value={hours} onChange={setHours} step="0.5" />
          <NumberField label="Días al mes" value={days} onChange={setDays} step="1" />
          <NumberField label="Precio del kWh" suffix="€" value={price} onChange={setPrice} step="0.01" />
        </>
      }
      results={
        <>
          <Big label="Te cuesta al mes" value={eur(result.costPerMonth)} note={`${result.kwhPerMonth.toLocaleString("es-ES")} kWh al mes`} />
          <Row label="Al año" value={eur(result.costPerYear)} />
          <p className="text-xs text-[var(--text-muted)]">
            Las potencias de la lista son orientativas: la de tu aparato viene en su etiqueta. Muchos no van siempre a tope (el aire
            acondicionado o la nevera se encienden y apagan solos), así que el gasto real suele ser algo menor.
          </p>
        </>
      }
      explanation={
        <>
          <h2>Cómo se calcula</h2>
          <p>
            El consumo es la potencia en kilovatios por las horas que está encendido: un aparato de 1.000 W durante una hora gasta 1 kWh. Por
            el precio del kWh de tu factura tienes lo que cuesta. Lo que más gasta en casa es lo que calienta o enfría: secadora, horno,
            radiadores, termo y aire acondicionado.
          </p>
          <h2>Qué precio del kWh poner</h2>
          <p>
            Míralo en tu factura, en el apartado de energía consumida. Si tienes una tarifa con horarios (o el PVPC), el precio cambia según
            la hora: poner la lavadora o la secadora en las horas más baratas puede rebajar bastante lo que cuestan.
          </p>
        </>
      }
    />
  );
}
