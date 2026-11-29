import { Link } from "../../components/Link";
import { usePageMeta } from "../../router";
import { CALCULATORS } from "./calculatorList";
import { ctaClass, secondaryCtaClass } from "./PublicLayout";

const FEATURES = [
  {
    title: "Ves a dónde va tu dinero",
    text: "Ingresos, gastos fijos y variables, y lo que te sobra cada mes. Puedes importar el extracto del banco en PDF o Excel en vez de apuntarlo a mano.",
  },
  {
    title: "Una nota de tu salud financiera",
    text: "Una puntuación de 0 a 100 que mira tu colchón, tus deudas, lo que ahorras y tu patrimonio frente al de tu edad, y te dice qué mirar primero.",
  },
  {
    title: "Deudas y ahorro, a la vista",
    text: "Lo que te queda por pagar de cada préstamo, tu fondo de emergencia y tus inversiones, con lo que llevas y lo que te falta.",
  },
  {
    title: "El mapa de tus cuentas",
    text: "Un diagrama de cómo entra y se mueve el dinero entre tus cuentas: la nómina, las transferencias, lo que sale de cada una.",
  },
];

/** La página de inicio: qué es Rumbo, por qué no ve tus datos y las calculadoras. */
export function Landing() {
  usePageMeta(
    "Rumbo · Tus finanzas claras, y solo tuyas",
    "Rumbo ordena tus ingresos, gastos, deudas y ahorro, y te dice qué mirar. Gratis, y con tus datos cifrados en tu dispositivo: ni nosotros podemos verlos.",
  );
  return (
    <>
      <section className="mx-auto mt-10 max-w-3xl text-center sm:mt-16">
        <p className="mb-3 text-xs font-bold tracking-widest text-[var(--series-income)] uppercase">Finanzas personales · Gratis</p>
        <h1 className="text-4xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-6xl">
          Tus finanzas claras.
          <br />Y solo tuyas.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-[var(--text-secondary)]">
          Rumbo ordena tus ingresos, gastos, deudas y ahorro, y te dice qué mirar primero. Tus datos se cifran en tu dispositivo con tu
          contraseña: ni nosotros podemos verlos.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/crear-cuenta" className={ctaClass}>
            Crear mi cuenta gratis
          </Link>
          <Link to="/calculadoras" className={secondaryCtaClass}>
            Probar las calculadoras
          </Link>
        </div>
      </section>

      <section className="mx-auto mt-14 max-w-4xl">
        <img
          src="/capturas/resumen.png"
          alt="La pantalla de Resumen de Rumbo, con lo que sobra al mes, la salud financiera y qué mirar primero"
          className="w-full rounded-[1.75rem] border border-[var(--border)] shadow-float"
          loading="lazy"
        />
      </section>

      <section className="mt-16 grid gap-4 sm:grid-cols-2">
        {FEATURES.map((f) => (
          <div key={f.title} className="rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-1)] p-6 shadow-card">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">{f.title}</h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">{f.text}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto mt-16 max-w-3xl rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-1)] p-6 shadow-card sm:p-8">
        <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">Por qué no podemos ver tus datos</h2>
        <div className="mt-4 flex flex-col gap-3 text-[var(--text-secondary)]">
          <p>
            Cuando escribes tu contraseña, tu navegador saca de ella una llave que nunca sale de tu dispositivo. Con esa llave se cifran tus
            datos antes de guardarse. A nuestro servidor solo llega un bloque cifrado que no se puede leer sin la llave.
          </p>
          <p>
            Por eso, si alguien entrara en el servidor, no vería tus finanzas. Y por eso tampoco nosotros podemos: no tenemos la llave. Es
            el mismo sistema que usan los gestores de contraseñas.
          </p>
          <p>
            La contrapartida: si olvidas la contraseña, nadie puede abrir tus datos. Al crear la cuenta te damos un código de recuperación
            para eso, y puedes descargar una copia de tus datos cuando quieras.
          </p>
        </div>
        <ul className="mt-5 grid gap-2 text-sm text-[var(--text-primary)] sm:grid-cols-3">
          <li className="rounded-2xl bg-[var(--gridline)] p-3">Sin publicidad</li>
          <li className="rounded-2xl bg-[var(--gridline)] p-3">Sin conectar tu banco</li>
          <li className="rounded-2xl bg-[var(--gridline)] p-3">Tus datos no se venden</li>
        </ul>
      </section>

      <section className="mt-16">
        <h2 className="text-center text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">Calculadoras gratis, sin cuenta</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {CALCULATORS.map((c) => (
            <Link
              key={c.slug}
              to={`/calculadoras/${c.slug}`}
              className="rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-1)] p-6 shadow-card transition-transform hover:-translate-y-0.5"
            >
              <h3 className="font-bold text-[var(--text-primary)]">{c.title}</h3>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">{c.summary}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-2xl text-center">
        <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">Empieza en dos minutos</h2>
        <p className="mt-2 text-[var(--text-secondary)]">Un email y una contraseña. Nada de conectar tu banco ni dar tu DNI.</p>
        <Link to="/crear-cuenta" className={`${ctaClass} mt-6`}>
          Crear mi cuenta gratis
        </Link>
      </section>
    </>
  );
}
