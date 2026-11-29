import type { ReactNode } from "react";
import { usePageMeta } from "../../router";
import { PageHeader } from "./PublicLayout";

const UPDATED = "29 de noviembre de 2026";
const CONTACT = "hola@jadueno.com";

function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <>
      <PageHeader eyebrow="Legal" title={title} intro={intro} />
      <article className="mx-auto flex max-w-2xl flex-col gap-3 text-[var(--text-secondary)] [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[var(--text-primary)] [&_a]:underline">
        <p className="text-sm text-[var(--text-muted)]">Última actualización: {UPDATED}</p>
        {children}
      </article>
    </>
  );
}

export function Privacy() {
  usePageMeta("Privacidad · Rumbo", "Qué datos guarda Rumbo y por qué no puede leer tus finanzas: van cifradas en tu dispositivo con tu contraseña.");
  return (
    <LegalPage title="Privacidad" intro="Qué guardamos de ti, y por qué no podemos leer tus finanzas.">
      <h2>Quién es el responsable</h2>
      <p>
        Rumbo lo hace Juan Antonio Madueño García, desarrollador de software en Málaga (España). Para cualquier cosa sobre tus datos:{" "}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>
      <h2>Tus datos financieros: cifrados, y no los podemos leer</h2>
      <p>
        Todo lo que apuntas en Rumbo (cuentas, ingresos, gastos, deudas, ahorro, propiedades) se cifra en tu navegador con una llave que
        sale de tu contraseña y que nunca nos llega. A nuestro servidor solo llega un bloque cifrado (AES-GCM de 256 bits). No podemos
        leerlo, ni nadie que entrara en el servidor. Tampoco podemos dárselo a nadie, porque no lo podemos abrir.
      </p>
      <h2>Lo que sí guardamos</h2>
      <p>
        Tu email, para identificar tu cuenta. Una huella de tu clave de acceso (no la contraseña, que no sale de tu dispositivo), con la
        que comprobamos que eres tú al entrar. Tus datos cifrados, y la llave de esos datos también cifrada, con tu contraseña y con tu
        código de recuperación. Y la fecha en que creaste la cuenta y en que guardaste por última vez.
      </p>
      <p>
        No usamos tu email para nada más: ni publicidad ni newsletter. La sesión se guarda en tu propio navegador.
      </p>
      <h2>Visitas y cookies</h2>
      <p>
        Contamos las visitas con Umami, una herramienta propia en nuestro servidor que no usa cookies ni guarda datos personales: solo
        qué páginas se ven (por ejemplo, qué calculadora), el tipo de dispositivo y el país, de forma agregada. También contamos, sin
        datos personales, cuándo alguien crea una cuenta o entra.
      </p>
      <p>
        Si lo aceptas en el aviso de cookies, también usamos Google Analytics (Google Ireland), con cookies, para entender mejor cómo se
        usa Rumbo. Sin tu permiso no se activa. Puedes cambiar de opinión cuando quieras desde «Cookies», al pie de la página o en «Tu
        cuenta». Ninguna de las dos ve nunca tus datos financieros: van cifrados y no salen de la app.
      </p>
      <h2>Para qué y con qué base</h2>
      <p>
        Para darte el servicio que pides al crear la cuenta: guardar tus datos y que puedas abrirlos desde tus dispositivos (RGPD, art.
        6.1.b, ejecución del contrato). Google Analytics, solo con tu consentimiento (art. 6.1.a).
      </p>
      <h2>Dónde están y quién más los toca</h2>
      <p>
        En un servidor propio en la Unión Europea. No vendemos ni cedemos tus datos a nadie. Las calculadoras funcionan enteras en tu
        navegador: lo que escribes en ellas no se envía.
      </p>
      <h2>Cuánto tiempo</h2>
      <p>Mientras tengas la cuenta. Si la borras, se borran al momento tu email, tus claves y tus datos cifrados.</p>
      <h2>Tus derechos</h2>
      <p>
        Puedes descargar tus datos (en «Tu cuenta», «Descargar copia») y borrar tu cuenta tú mismo desde la app. Para cualquier otro derecho
        (acceso, rectificación, oposición, limitación) escríbenos a <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. Si crees que no lo
        hemos hecho bien, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).
      </p>
      <h2>Si olvidas la contraseña</h2>
      <p>
        Como no tenemos la llave de tus datos, no podemos recuperarlos por ti. Para eso está el código de recuperación que te damos al crear
        la cuenta. Sin la contraseña y sin el código, los datos no se pueden abrir.
      </p>
    </LegalPage>
  );
}

export function Terms() {
  usePageMeta("Condiciones · Rumbo", "Condiciones de uso de Rumbo, la app gratuita de finanzas personales con tus datos cifrados.");
  return (
    <LegalPage title="Condiciones" intro="Lo que puedes esperar de Rumbo, y lo que no.">
      <h2>Qué es Rumbo</h2>
      <p>
        Una herramienta gratuita para ordenar tus finanzas personales: apuntas tus ingresos, gastos, deudas y ahorro y te enseña cómo vas.
        La hace Juan Antonio Madueño García (<a href={`mailto:${CONTACT}`}>{CONTACT}</a>).
      </p>
      <h2>No es asesoramiento financiero</h2>
      <p>
        Las cifras, la puntuación de salud financiera, las recomendaciones y las calculadoras son orientativas y genéricas: no tienen en
        cuenta toda tu situación ni son una recomendación personalizada de inversión. Antes de una decisión importante, consulta con un
        profesional.
      </p>
      <h2>Tu cuenta y tu contraseña</h2>
      <p>
        Eres responsable de tu contraseña y de tu código de recuperación. Como tus datos van cifrados con ellos, si los pierdes los dos no
        podemos recuperar tus datos. Te recomendamos descargar una copia de vez en cuando.
      </p>
      <h2>El servicio</h2>
      <p>
        Hacemos lo posible para que Rumbo funcione bien y tus datos estén a salvo, pero se ofrece tal cual, sin garantías. Podemos cambiarlo
        o, si algún día dejara de existir, avisaríamos con tiempo para que descargues tus datos.
      </p>
      <h2>Uso correcto</h2>
      <p>No intentes acceder a cuentas de otros, saturar el servicio ni usarlo para algo ilegal. Podemos cerrar las cuentas que lo hagan.</p>
      <h2>Ley aplicable</h2>
      <p>
        Estas condiciones se rigen por la ley española. Tus datos se tratan como explica la <a href="/privacidad">política de privacidad</a>.
      </p>
    </LegalPage>
  );
}
