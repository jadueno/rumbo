# Rumbo

[![CI](https://github.com/jadueno/rumbo/actions/workflows/ci.yml/badge.svg)](https://github.com/jadueno/rumbo/actions/workflows/ci.yml)

App de finanzas personales para ver de un vistazo cómo va tu economía: ingresos, gastos, deudas, ahorro/inversión, una nota de salud financiera y recomendaciones. Gratis y pública en **[rumbo.jadueno.com](https://rumbo.jadueno.com)**, con **cifrado de extremo a extremo**: tus datos se cifran en tu navegador con tu contraseña y el servidor solo guarda bloques que no puede leer. Tiene además calculadoras gratis sin cuenta (hipoteca, interés compuesto, fondo de emergencia y consumo de electrodomésticos).

📐 Si te interesa la arquitectura, las decisiones técnicas y los bugs reales encontrados durante el desarrollo, están en **[ARCHITECTURE.md](ARCHITECTURE.md)**.

## Capturas

Datos ficticios de ejemplo, no los reales del dueño de la app.

| Resumen (escritorio) | Ingresos y gastos (escritorio) | Resumen (móvil) |
| --- | --- | --- |
| ![Resumen](docs/screenshots/resumen-desktop.png) | ![Ingresos y gastos](docs/screenshots/gastos-desktop.png) | ![Resumen en móvil](docs/screenshots/resumen-movil.png) |

**Importar movimientos bancarios** — sube el extracto del banco (cualquier banco en `.xls`/`.xlsx`/`.csv` — probado con ING e Ibercaja —, Bankinter o BBVA en PDF) y la app detecta qué gastos recurrentes no tienes apuntados, agrupando el mismo comercio aunque el banco cambie el código de operación cada mes:

![Importar movimientos bancarios](docs/screenshots/importar-extractos-desktop.png)

## Configuración inicial (solo la primera vez)

Necesitas Node.js, npm y Docker instalados.

```bash
# 1. Variables de entorno
cp .env.example .env
cp backend/.env.example backend/.env
# Edita ambos .env y pon tu propia contraseña de Postgres (debe
# coincidir en los dos archivos, tanto en POSTGRES_PASSWORD como
# dentro de DATABASE_URL).

# 2. Base de datos
docker compose up -d

# 3. Backend
cd backend
npm install
npm run migrate:up   # crea las tablas
cd ..

# 4. Frontend
npm install
```

En `backend/.env` pon también `SESSION_SECRET` (`openssl rand -hex 32`). Arranca y crea tu cuenta desde la app:
la primera pantalla te pide el nombre y la fecha de nacimiento, o importar una copia.

Si vienes de una instalación de antes de las cuentas (con tus datos en las tablas `accounts`, `incomes`…),
`npm run export-legacy -- copia.json` (en `backend/`) los saca en formato de copia de Rumbo para importarlos al
crear la cuenta. El fichero va sin cifrar: bórralo después. Hasta que exista al menos una cuenta, `npm run migrate:up`
no borra esas tablas: se para y te lo recuerda.

## Arrancar en el día a día

Necesitas 3 cosas corriendo a la vez (cada una en su terminal, o usa `~/AI/proyectos/start-project.sh rumbo` si lo tienes configurado para levantarlas todas de golpe):

```bash
# 1. Base de datos
docker compose up -d

# 2. Backend
cd backend && npm run dev     # http://localhost:3001

# 3. Frontend (desde la raíz del proyecto)
npm run dev                   # http://localhost:5183 (y accesible en tu red/Tailscale, ver abajo)
```

Abre `http://localhost:5183` en el navegador.

## Tests

```bash
npm test              # frontend: dominio + componentes (Vitest + React Testing Library)
cd backend && npm test  # backend: casos de uso + integración HTTP real (ver backend/README.md)
npm run test:e2e      # E2E: backend + frontend + Postgres de test reales, con Playwright
```

## Usar desde el móvil

El frontend arranca con `--host`, así que ya escucha en todas las interfaces de red, no solo en `localhost`. Para verlo desde el móvil sin salir a internet, lo más simple y privado es [Tailscale](https://tailscale.com):

1. Instala Tailscale en el Mac y en el móvil, e inicia sesión con la misma cuenta en los dos.
2. En el Mac, mira tu IP de Tailscale: `tailscale ip -4` (algo como `100.x.y.z`).
3. Con los 3 servicios arrancados (ver arriba), abre en el navegador del móvil: `http://<esa-IP>:5183`.

Notas:
- El backend debe escuchar en `0.0.0.0` (ya viene así configurado en `backend/src/index.ts`) para que el móvil pueda llegar a la API, no solo el propio Mac.
- El frontend detecta solo el host desde el que se cargó la página para llamar a la API (`src/data/api.ts`), así que no hace falta configurar nada aparte al cambiar de red local a Tailscale.
- Si prefieres no usar Tailscale, sirve cualquier red donde el móvil y el Mac se vean entre sí (misma WiFi) usando la IP local del Mac en vez de la de Tailscale — pero entonces solo funciona en esa red, no desde fuera de casa.

## Datos

- **Todo lo tuyo es un único documento cifrado (la «bóveda»)**: perfil, cuentas, ingresos, gastos, deudas, transferencias, seguimientos de ahorro, propiedades y la colocación del diagrama de Flujo. Se edita desde la app y se guarda cifrado solo, al momento. Las reglas (importes no negativos, borrar una cuenta borra lo suyo, un solo fondo de emergencia…) se aplican en el navegador (`src/domain/vault.ts`).
- **«Tu cuenta»** (al final de la navegación): descargar y restaurar una copia en JSON, cambiar la contraseña, cerrar sesión y borrar la cuenta.
- **Perfil (nombre, fecha de nacimiento, objetivo del fondo de emergencia)**: la edad se calcula sola a partir de la fecha de nacimiento. Se edita desde el botón "Perfil" de la pantalla "Resumen".
- El **saldo pendiente de cada deuda** no se edita a mano: cada deuda guarda su saldo conocido y el mes al que corresponde (`balanceAsOf`), y la app resta una cuota por cada mes transcurrido desde entonces.
- El **fondo de emergencia y las inversiones** (pantalla "Ahorro") funcionan igual que las deudas pero al revés: se vinculan a una cuenta y guardan un saldo de partida + el mes al que corresponde, y la app suma sola cada mes el balance neto de esa cuenta desde entonces. El fondo de emergencia es como mucho uno; las inversiones pueden ser varias.
- El **score de salud financiera** (pantalla "Resumen") combina tasa de ahorro, carga de deuda, progreso del fondo de emergencia y dinero ocioso en un único número 0-100, con desglose explicado factor a factor.
- Cada **cuenta** (pantalla "Ingresos y Gastos") enseña sus ingresos, gastos y transferencias. Un gasto se puede marcar como **pago anual repartido en 12 meses** (seguros, IBI…): su total anual forma la **reserva** de la cuenta, el dinero que debe quedar siempre en ella a final de mes para cuando llegue el cargo. Al tocar una fila de movimientos se queda marcada, para ir revisando. Desde la tarjeta se puede elegir la cuenta del **fondo de emergencia**, que enseña lo que debería tener guardado: los meses de gastos del objetivo más su reserva. Las cuentas con una **inversión** vinculada enseñan lo que deberían tener, con el mismo cálculo que la pantalla de Ahorro.
- Las **propiedades** (pantalla "Ahorro") guardan nombre + valor estimado de mercado, que suma al patrimonio neto. Si dan alquiler, se vincula el ingreso (y los gastos) a esa propiedad para ver el beneficio neto.

## Estructura

- `src/domain/` — tipos y cálculos financieros puros (sin UI, sin red).
- `src/data/` — `crypto.ts` (cifrado), `account.ts` (entrar, registrarse, recuperar), `auth.ts` (sesión y clave), `api.ts` y `useFinancialData.ts` (la bóveda y el estado de la app).
- `src/features/` — una pantalla por carpeta (resumen, gastos [ingresos+gastos+transferencias+cuentas], deudas, ahorro), con sus formularios de alta. `perfil/` es la excepción: no es una sección de navegación, es el contenido del modal que abre el botón "Perfil" de "Resumen". Las recomendaciones tampoco tienen pantalla propia: la lista completa vive en la tarjeta "Qué deberías mirar" de "Resumen".
- `src/components/Modal.tsx` — cascarón de modal compartido (overlay, cabecera, cerrar), usado por el modal de Perfil y el de importar extractos bancarios.
- `src/components/` — piezas de UI reutilizables (incluye `ConfirmProvider`, el modal de confirmación de borrados).
- `src/features/publico/` — página de inicio, calculadoras y páginas legales (sin cuenta); `auth/` y `cuenta/`, entrar, crear la cuenta, puesta en marcha y «Tu cuenta».
- `backend/` — API en Node + TypeScript (Fastify) sobre Postgres, arquitectura hexagonal (`domain/` → `application/` → `infrastructure/`): usuarios y bóvedas cifradas. Ver `backend/README.md`.
- `docker-compose.yml` — Postgres local, puerto 5433.

## Privacidad

- **Cifrado de extremo a extremo.** De tu contraseña salen, en el navegador, una clave para entrar (lo único que llega al servidor, que la guarda con scrypt) y otra para cifrar, que no sale de tu dispositivo. Los datos se cifran con AES-GCM antes de guardarse: en la base de datos solo hay emails, huellas y bloques que nadie puede leer. Detalles en ARCHITECTURE.md, «Cuentas y cifrado de extremo a extremo».
- **Si olvidas la contraseña**, el código de recuperación que se da al crear la cuenta es la única forma de volver a entrar: nadie más tiene la llave.
- **Sin publicidad, sin conectar el banco y sin vender datos.** Los extractos bancarios se leen en el navegador, sin subirse a ningún sitio. Las calculadoras también funcionan enteras en el navegador.
- **Visitas:** Umami sin cookies (siempre) y Google Analytics solo si se acepta el aviso de cookies. Ninguna ve los datos financieros.
- Política de privacidad y condiciones: [rumbo.jadueno.com/privacidad](https://rumbo.jadueno.com/privacidad) y [/condiciones](https://rumbo.jadueno.com/condiciones).
