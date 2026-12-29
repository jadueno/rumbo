# Arquitectura y decisiones técnicas

Este documento explica cómo está construida la aplicación y por qué, pensado para quien quiera revisar el proyecto como muestra de trabajo (arquitectura, decisiones, testing) más que como manual de uso — para eso está el [README](README.md).

## Visión general

Rumbo es una aplicación de salud financiera personal: dashboard, ingresos, gastos, deudas, ahorro/inversión y recomendaciones automáticas, con CRUD completo (crear/editar/borrar con confirmación) sobre ingresos, gastos, deudas, transferencias y cuentas bancarias. Desde el 2026-11-29 es multiusuario y pública (rumbo.jadueno.com), con **cifrado de extremo a extremo**: los datos de cada persona son un único documento (la «bóveda») que se cifra en su navegador con una clave que sale de su contraseña. El servidor guarda bloques que no puede leer. Por eso toda la lógica (cálculos y reglas de negocio) vive en el frontend, y el backend solo gestiona cuentas y bloques cifrados.

```
Frontend (React + TS)                         Backend (Fastify + TS)              PostgreSQL
  dominio puro + bóveda                         hexagonal                           users, vaults
  cifra/descifra con Web Crypto  ──HTTP/JSON──▶  cuentas + bloques cifrados ──SQL──▶  (bloques que no lee)
```

Además de la app, hay páginas públicas sin cuenta (`src/features/publico/`): la página de inicio, cuatro calculadoras (hipoteca, interés compuesto, fondo de emergencia y consumo de electrodomésticos) y las páginas legales.

## Stack y por qué

| Capa | Elección | Motivo |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite | Rápido de iterar, tipado de extremo a extremo |
| Estilos | Tailwind v4 + variables CSS | Sistema de color validado (contraste, daltonismo) sin librería de componentes |
| Backend | Node + TypeScript + Fastify | Overhead mínimo, tipado compartido con el frontend a nivel de contrato |
| Base de datos | PostgreSQL en Docker (local) | Ver "Privacidad por diseño" más abajo — se descartó una BD gestionada en la nube a propósito |
| Migraciones | `node-pg-migrate` | Migraciones versionadas en TypeScript en vez de SQL suelto o *sync* automático de esquema |
| Sin ORM | Repositorios con `pg` + SQL explícito | El volumen de queries es pequeño y controlado; un ORM añadiría una capa de indirección sin beneficio claro aquí |
| Enrutado mínimo propio | `src/router.ts` (pushState + popstate) | Las páginas públicas necesitan URL propia para enlazarse y salir en Google; dentro de la app las secciones siguen siendo estado. Una librería de rutas sería demasiado para ocho direcciones |
| Cifrado | Web Crypto (PBKDF2, HKDF, AES-GCM) | Lo trae el navegador: sin dependencias en la pieza más delicada (ver «Cuentas y cifrado de extremo a extremo») |

## Arquitectura hexagonal (backend)

```
backend/src/
  domain/           tipos (User, Sealed, StoredVault) + puertos (UserRepository, VaultRepository)
  application/      casos de uso: users.ts (registro, entrar, recuperar, contraseña, borrar) y vaults.ts
  infrastructure/
    db/             pool de conexión, migraciones, repositorios Postgres
    http/           servidor Fastify, rutas, token de sesión, scrypt
  scripts/          exportLegacy.ts: saca los datos de las tablas de antes de la bóveda
```

Desde el cifrado de extremo a extremo, el backend ya no sabe nada de cuentas bancarias ni de gastos: solo de usuarios y de bloques cifrados. El flujo es el de siempre, **repositorio Postgres → caso de uso con validación → ruta HTTP**, con los repositorios inyectados (así los casos de uso se prueban sin base de datos). Las validaciones que quedan son de forma (que un bloque cifrado sea base64 de tamaño razonable, que la clave de entrar sean 32 bytes, que no se pidan menos de 100.000 vueltas de PBKDF2); las de negocio viven en `src/domain/vault.ts`.

## Modelo de dominio (frontend)

`src/domain/calculations.ts` contiene toda la lógica financiera como funciones puras (sin React, sin `fetch`, sin estado): totales de ingresos/gastos, tasa de ahorro, ratio deuda/ingresos, generación de recomendaciones, y el balance por cuenta bancaria. Las pantallas solo llaman a estas funciones y renderizan — la lógica de negocio no vive dentro de componentes de UI, así que se puede razonar sobre ella (o testear) de forma aislada.

Dos piezas de lógica destacables:

- **Saldo de deuda sin input manual**: cada deuda guarda un saldo conocido y el mes al que corresponde (`balanceAsOf`). La función `estimatedRemainingBalance` resta una cuota por cada mes transcurrido desde entonces hasta hoy — el dato nunca queda desactualizado sin que el usuario tenga que acordarse de tocarlo cada mes.
- **El mismo patrón, invertido, para fondo de emergencia e inversiones**: cada `SavingsTracker` se vincula a una cuenta y guarda un saldo de partida + el mes al que corresponde. En vez de restar una cuota fija (como la deuda), `estimatedTrackerBalance` suma, por cada mes transcurrido, el balance neto *actual* de la cuenta vinculada (`balanceByAccount(...).balance`: ingresos + transferencias entrantes − gastos − transferencias salientes) — reutilizando un cálculo que ya existía para otra pantalla, en vez de duplicar la lógica de "cuánto entra/sale de esta cuenta". Es una aproximación (asume que ese ritmo mensual se ha mantenido constante), igual que la de las deudas.
- **Recomendaciones basadas en reglas, no en IA**: un motor de reglas (`buildRecommendations`) detecta señales concretas — dinero acumulado sin destino en cuentas corrientes, tasa de ahorro por debajo de un umbral, fondo de emergencia incompleto, carga de deuda alta, cashflow negativo, cuentas concretas en descubierto, patrimonio por debajo del recomendado para la edad, varias deudas activas a la vez, ingresos o cuentas sin diversificar, fondo de emergencia completo sin ninguna inversión en marcha — y las prioriza por severidad. Determinista y explicable, no una caja negra.
- **El sobrante de una cuenta no tapa el descubierto de otra, ni en la cabecera de "Ingresos y Gastos" ni en las recomendaciones.** `totalAccountShortfall`/`totalAccountSurplus` operan sobre `balanceByAccount` cuenta a cuenta, no sobre el neto global de `totalMonthlyIncome`/`totalMonthlyExpenses`: si BBVA cierra en -1500€ e ING en +725€, lo que "falta" es 1500€, no el neto de -775€, porque el sobrante de ING es su propio ahorro, no dinero ya movido a BBVA. Cuando alguna cuenta está en descubierto, `buildRecommendations` lo señala como recomendación (moviendo manualmente el sobrante de otras cuentas si lo hay), nunca como una compensación automática.
- **Score de salud financiera (0-100) explicable, no una caja negra**: `scoreFromMetrics`/`financialHealthScore` combinan tasa de ahorro, carga de deuda, progreso del fondo de emergencia y ratio de dinero ocioso en un único número mediante una media ponderada con pesos y umbrales fijos y documentados (los mismos umbrales que ya usa `buildRecommendations`, para que el score y las recomendaciones cuenten siempre la misma historia). Cada factor se muestra desglosado en la UI con su propia explicación, nunca solo el número final.
- **Propiedades: valor de mercado suma al patrimonio, el alquiler no se cuenta dos veces.** `currentNetWorth` suma el valor estimado de las propiedades a los seguimientos de ahorro/inversión (menos la deuda pendiente, que ya incluye cualquier hipoteca dada de alta como deuda genérica — no hace falta vincular explícitamente propiedad↔hipoteca). El alquiler que puedan dar es un flujo, no un saldo: `incomes`/`expenses` tienen un `propertyId` (FK real a `properties.id`, `ON DELETE SET NULL`) y `rentalProfitByProperty` calcula el beneficio neto agrupando por esa relación, solo con fines informativos, sin sumarlo de nuevo al patrimonio — ya cuenta como ingreso normal en `totalMonthlyIncome`. Existe también un campo `property` de texto libre, independiente y sin relación, para una nota que no tiene por qué corresponder a una propiedad real.
- **`propertyId` es una FK real, a diferencia de cómo las cuentas se referencian por nombre.** Antes de esta relación, `property` (texto) se comparaba carácter a carácter contra `properties.name` para calcular `rentalProfitByProperty` — frágil ante un typo o una mayúscula distinta, y sin ninguna limpieza si la propiedad se borraba (la nota se quedaba huérfana para siempre). Al ser `propertyId` una FK de Postgres con `ON DELETE SET NULL`, borrar una propiedad limpia el vínculo automáticamente sin ningún código de cascada a mano — a diferencia del borrado de cuentas (referenciadas por nombre en 4 tablas distintas), que si necesita cascada manual porque ahí sí sería una migración de mayor calado convertir esas referencias en FKs reales.
- **La tasa de ahorro se deriva de los seguimientos reales, no de una lista fija.** La primera versión de `savingsRate` tenía un nombre de cuenta de ahorro hardcodeado en el código y miraba un flag manual (`isSavingsOrInvestment`) en las transferencias — funcionaba, pero vivía desconectada de la funcionalidad real de seguimiento de fondo de emergencia/inversiones que se construyó después. Se refactorizó para que `deliberateSavingsAndInvestment`/`idleSurplus` calculen sobre el conjunto de cuentas que tienen un `SavingsTracker` vinculado en ese momento: lo que hay tracked es "deliberado", el resto con saldo positivo es "sin destino". Así la tasa se mantiene correcta aunque el usuario cree, borre o cambie de cuenta un seguimiento, sin tocar ningún dato de "configuración". El flag `isSavingsOrInvestment`, ya sin ningún consumidor, se acabó eliminando del todo (tipo, columna en Postgres vía migración, repositorio) en vez de dejarlo como dato muerto.

## Recalculado reactivo de extremo a extremo

Todas las pantallas reciben el mismo `FinancialProfile`, calculado a partir de la bóveda (`financialProfileOf`). `useFinancialData` conserva la interfaz de cuando cada cosa era una petición a la API (`addExpense`, `removeAccount`…), así que las pantallas no cambiaron al pasar a la bóveda: cada operación aplica una función pura de `domain/vault.ts`, el cambio se ve al momento y se guarda cifrado detrás (en fila, para que cada guardado parta de la versión del anterior). Si otro dispositivo guardó antes, el servidor responde 409 con su bóveda y el navegador vuelve a aplicar la misma operación encima, sin pisar nada; si no se puede guardar, se deshace y se avisa.

## Confirmación de borrado sin `window.confirm`

Todo borrado (ingreso, gasto, deuda, transferencia, cuenta) pasa por un modal de confirmación propio, no por el `confirm()` nativo del navegador. Está implementado como un contexto de React (`ConfirmProvider` + hook `useConfirm`) que expone una función `confirm(mensaje): Promise<boolean>`: guarda el mensaje pendiente en estado, renderiza el modal, y resuelve la promesa cuando el usuario pulsa un botón. Cualquier pantalla puede hacer `if (await confirm(...)) { borrar(); }` sin preocuparse de cómo se renderiza el modal.

## Reglas de negocio reales, no solo CRUD

Viven en `src/domain/vault.ts` (funciones puras: reciben la bóveda y devuelven otra nueva, o lanzan `VaultError` con el motivo para el formulario), con los mismos mensajes que tenía la API:

- **Borrado de cuentas, en cascada.** Ingresos, gastos, transferencias y seguimientos referencian la cuenta por nombre. Borrar una cuenta borra todo lo suyo, y renombrarla cambia el nombre en todos ellos. La alternativa (bloquear el borrado hasta vaciar la cuenta a mano) se probó primero y generaba «cuentas fantasma».
- **Como mucho un fondo de emergencia, y cada cuenta en un único seguimiento** (si no, el mismo dinero se contaría dos veces). Las inversiones no tienen límite.
- **Borrar una propiedad quita el vínculo** (`propertyId`) de sus ingresos y gastos, sin borrarlos: lo que antes hacía la FK con `ON DELETE SET NULL`.
- **La reserva se calcula, no se guarda.** Un gasto anual lleva `yearly: true` (sin la marca, el campo ni se guarda) y `accountReserve` suma ×12 los de cada cuenta. Así no hay una cifra a mano que se quede vieja al cambiar un importe.
- **Importar una copia la pasa por las mismas reglas** (`parseVault`), para que una copia rota o manipulada no deje la bóveda en un estado imposible.

## Perfil y puesta en marcha

- **El perfil (nombre, fecha de nacimiento, meses de colchón) es parte de la bóveda.** Una cuenta nueva empieza con la bóveda vacía y, hasta tener nombre y fecha (`needsOnboarding`), enseña la puesta en marcha (`features/cuenta/OnboardingScreen.tsx`): rellenar el perfil o importar una copia.
- **Perfil no tiene sección propia en el menú, a propósito.** Se edita desde un modal en «Resumen»: con tantas secciones, una más para algo que se toca una vez no compensaba.
- **«Tu cuenta» tampoco:** copias, contraseña, cerrar sesión y borrar la cuenta van en un modal desde el final de la navegación.

## Importación de extractos bancarios

Cada banco exporta sus movimientos en un formato distinto y sin categorías fiables; en vez de pedir que se traduzcan a mano, `domain/statementImport.ts` normaliza los formatos reales que maneja a la misma forma interna, agrupa transacciones del mismo comercio y las compara contra los gastos ya apuntados en la app — todo en el navegador, sin subir el archivo a ningún sitio.

- **El CSV/XLS es genérico por banco, el PDF no.** `findColumnMap` no busca "ING": busca cabeceras que *contengan* palabras como `IMPORTE`, `DESCRIP`/`CONCEPTO` o `FECHA`, así que cualquier extracto en `.xls`/`.xlsx`/`.csv` con esas columnas se reconoce sin escribir nada específico para ese banco — probado con ING e Ibercaja. El PDF, en cambio, no tiene una tabla real (solo texto posicionado) y cada banco lo maqueta distinto, así que ahí sí hace falta un parser dedicado por banco (Bankinter, BBVA).
- **Si el extracto trae "Concepto" y "Descripción" a la vez** (p. ej. Ibercaja: `Concepto` = tipo genérico de movimiento como "RECIBO", `Descripción` = comercio real), `findColumnMap` prioriza explícitamente `DESCRIP` sobre `CONCEPTO` — agrupar por el comercio concreto es lo útil aquí, no por el tipo de movimiento.

- **PDF sin librería de "extracción de tablas"**: ni Bankinter ni BBVA tienen una tabla real en su PDF, solo texto posicionado. `data/readPdfStatement.ts` reconstruye cada línea agrupando los fragmentos de texto de `pdfjs-dist` por su coordenada Y (misma fila) y ordenándolos por X (orden de columnas); `parseBankinterPdfLines`/`parseBbvaPdfLines` extraen los movimientos con expresiones regulares sobre esas líneas ya reconstruidas.
- **Dos layouts de PDF completamente distintos, dos estrategias distintas de importe.** Bankinter no imprime el importe de cada movimiento, solo el saldo resultante: el texto reconstruido pierde además la alineación que distinguiría cargo de abono en una columna fija, así que `parseBankinterPdfLines` arrastra el "saldo anterior" de cada sección y calcula cada importe como `saldo_nuevo − saldo_anterior` — el signo sale solo, y de paso sirve de comprobación (la suma tiene que cuadrar con el saldo final impreso). BBVA sí imprime el importe con signo en la propia línea del movimiento, así que `parseBbvaPdfLines` lo lee directamente sin necesidad de arrastrar ningún saldo.
- **BBVA no imprime el año en cada movimiento** (solo `DD/MM`): se toma del encabezado "Fecha de emisión" del extracto, asumiendo el año anterior si el mes del movimiento es posterior al de emisión (caso de un extracto de enero con algún movimiento de finales de diciembre).
- **No hay forma fiable de saber a qué banco pertenece un PDF sin intentar parsearlo** (la extensión es la misma para los dos): `readStatementFile.ts` prueba primero `parseBankinterPdfLines` y, si no reconoce ninguna sección, cae a `parseBbvaPdfLines`. Añadir un tercer banco en PDF es añadir su propio `parseXPdfLines` a esta misma cadena.
- **Detecta traspasos entre tus propias cuentas sin datos hardcodeados.** Bankinter mezcla movimientos entre cuentas propias ("TRANS /Juan Antonio Madueño Ga") con gastos reales, sin categoría que los distinga (a diferencia de ING, que sí marca "Movimientos excluidos"). En vez de hardcodear un nombre, `isInternalTransfer` extrae el apellido del titular de la propia cabecera del PDF ("Estimado Sr. ...") y lo usa para detectar traspasos a nombre propio — genérico para cualquier extracto de Bankinter, no acoplado a una persona concreta.
- **Un PDF puede traer varias cuentas a la vez** (nómina y corriente en el mismo extracto mensual): cada `StatementSection` detectada se muestra por separado con su propio selector para asignarla a la cuenta de la app que corresponda, en vez de asumir una única cuenta por archivo.
- **Bug real de compatibilidad encontrado y corregido en Safari/iOS**: `pdfjs-dist` falla al cargar porque usa `Promise.withResolvers` (no existe en Safari < 17.4) y falla al leer el texto porque `page.getTextContent()` hace internamente `for await (const value of readableStream)`, que necesita que `ReadableStream` soporte iteración asíncrona — poco fiable en Safari/iOS. Se añadió un polyfill de `Promise.withResolvers` y se sustituyó `getTextContent()` por una lectura manual del mismo stream con `getReader()`/`read()`, sin cambiar el resultado. Verificado en Chromium (Playwright) y confirmado por el usuario en Safari/iOS tras el fix.

## Cuentas y cifrado de extremo a extremo

Rumbo guarda datos financieros de otras personas, así que se diseñó para que el servidor no pueda leerlos: ni quien lo administra ni quien entrara en él. Es el esquema de los gestores de contraseñas, todo con Web Crypto (`src/data/crypto.ts`, sin dependencias):

- **De la contraseña salen dos claves, en el navegador.** PBKDF2-SHA256 con 600.000 vueltas y una sal por cuenta da una clave maestra; de ella, HKDF saca la **clave de entrar** (lo único que llega al servidor, que además la guarda con scrypt) y la **clave de envolver** (no sale del navegador).
- **Los datos se cifran con una clave de datos aleatoria** (AES-GCM de 256 bits), que se guarda envuelta con la clave de envolver. Cambiar la contraseña solo vuelve a envolverla: los datos no se tocan.
- **El código de recuperación** (32 caracteres, 160 bits al azar, en un alfabeto sin letras que se confundan) envuelve la misma clave de datos y tiene su propia clave de entrar. Con él se pone otra contraseña sin perder nada. Sin contraseña y sin código, los datos no se pueden abrir: es la contrapartida, y la app lo explica al crear la cuenta.
- **La clave de datos se guarda en IndexedDB como `CryptoKey` no extraíble** (`src/data/auth.ts`): el navegador la usa para descifrar sin pedir la contraseña al abrir la app, pero ni un script de la página puede sacar sus bytes. Cerrar sesión la borra.
- **El servidor no dice quién tiene cuenta.** `POST /auth/params` devuelve la sal y las vueltas de un email; para uno que no existe, unas falsas pero estables (HMAC del email con el secreto del servidor). Entrar con un email desconocido hace el mismo scrypt que con una clave mala y responde lo mismo.
- **El navegador no acepta menos de 100.000 vueltas**, por si un servidor manipulado intentara debilitar la clave.
- **Token de sesión HMAC con usuario y versión de sesión** (`infrastructure/http/sessionToken.ts`, 30 días). Cambiar la contraseña o recuperar la cuenta sube la versión y deja sin valor los tokens de los demás dispositivos.
- **Límites de intentos por IP** en todo lo que prueba claves (10/min) y en el registro (5/hora): scrypt es caro a propósito.
- **Conflictos entre dispositivos:** cada bóveda tiene versión y `PUT /vault` solo guarda si sigue siendo la que leyó el navegador (ver «Recalculado reactivo»).
- **Copias:** «Descargar copia» saca la bóveda en JSON sin cifrar (avisando), e «Importar una copia» la valida con las reglas de la bóveda.

## Privacidad por diseño

Es una app de finanzas personales reales, así que la privacidad no es un añadido sino una restricción de diseño desde el principio:

- **Base de datos propia, no gestionada por un tercero.** En local, Postgres en Docker; en producción, Postgres local en el propio VPS (ver "Despliegue en producción" más abajo) — nunca un proveedor de base de datos gestionada. Se evaluó explícitamente Supabase (había un servidor MCP ya conectado) frente a esta opción para el desarrollo local, y se optó por mantener los datos financieros reales fuera de cualquier proveedor externo.
- **Cifrado de extremo a extremo.** Ver «Cuentas y cifrado de extremo a extremo»: en la base de datos solo hay emails, huellas scrypt y bloques cifrados.
- **Datos reales fuera del repositorio.** Los `.env` están en `.gitignore`. Las capturas de la página de inicio se hicieron con una cuenta de datos ficticios.
- **Analítica que nunca ve los datos (igual que Hybrid Daily).** Umami (stats.jadueno.com, en el propio VPS) cuenta visitas y eventos sin cookies ni datos personales; Google Analytics, por el mismo contenedor de Tag Manager que jadueno.com, solo con consentimiento (Consent Mode v2 denegado por defecto, aviso de cookies propio, `src/data/analytics.ts`). Las dos solo ven la dirección de la página y eventos sin datos (`signup`, `login`, `recover`, `import_copy`): nada de la bóveda. El informe semanal de Umami (los lunes por email) añade para Rumbo los usuarios registrados y las calculadoras más vistas; lee la base de Rumbo con un rol de solo lectura que únicamente puede ver `users.created_at`.
- **Acceso local sin salir a internet.** El acceso remoto en el día a día se sigue haciendo por Tailscale (red privada punto a punto) cuando no hace falta el despliegue público — el backend escucha en todas las interfaces y el frontend llama a la API usando el mismo host desde el que se cargó la página (`window.location`), en vez de una URL fija (salvo que `VITE_API_URL` la fije, como en el build de producción), para que funcione igual en `localhost`, en red local o en Tailscale sin configuración extra.
- **Auditoría de historial antes de hacer el repo público.** Antes de subir el proyecto a GitHub se auditó *todo* el historial de commits (no solo el estado actual) buscando cualquier dato real que hubiera quedado en un mensaje de commit o en un valor de ejemplo (placeholders de formulario, contraseñas por defecto). Se encontraron dos mensajes de commit que mencionaban entidades reales y un placeholder con una fecha real, y se reescribieron de forma no interactiva (`git filter-branch --msg-filter`) antes de publicar — el contenido de los commits no cambió, solo el texto descriptivo.

## Despliegue en producción

`rumbo.jadueno.com` corre en el mismo VPS que el resto de proyectos personales (mismo patrón que PokéVault): un clon git plano en `/var/www/rumbo.jadueno.com`, frontend servido como estático por nginx desde `dist/` y backend compilado corriendo con PM2 (`rumbo-api`, puerto interno 3005) detrás de un `proxy_pass` de nginx en `/api/`. Postgres es una instancia local del propio VPS, no un servicio gestionado.

- **Deploy automático al hacer merge a `main`, pero solo si CI pasa primero.** `.github/workflows/deploy.yml` escucha `workflow_run` del workflow `CI` (no el evento `push` directamente) y solo se ejecuta si `conclusion == 'success'` — un commit que rompe lint/tests/build nunca llega a desplegarse, aunque esté en `main`.
- **La CI de GitHub Actions no tiene acceso de shell al servidor.** Se conecta por SSH con una clave dedicada (`DEPLOY_SSH_KEY`, generada solo para esto) que en `authorized_keys` del VPS lleva un `command="/home/ubuntu/deploy-rumbo.sh"` forzado más `no-pty,no-port-forwarding,no-X11-forwarding,no-agent-forwarding`: da igual qué comando mande el cliente SSH, el servidor solo ejecuta ese script. Si el secret se filtrara alguna vez, lo máximo que permite es volver a correr el propio deploy, no una shell arbitraria en un servidor que también aloja otros proyectos con datos reales.
- **`deploy-rumbo.sh`** (en el VPS, fuera del repo) hace `git fetch` + `git reset --hard origin/main`, build de frontend y backend, `node-pg-migrate up` contra la base real (aditivo, igual que se hacía a mano) y `pm2 restart rumbo-api`; usa `flock` para no pisarse si dos deploys se solapan, y deja log en `/home/ubuntu/deploy-rumbo.log`.
- **Paso de las tablas antiguas a la bóveda (una vez).** La migración `1795900000000_users-and-vaults` solo añade `users` y `vaults`; las tablas de antes (`accounts`, `incomes`…) se quedan hasta pasar los datos reales: `npm run export-legacy -- copia.json` en el servidor los saca en formato de bóveda, se crea la cuenta en la web, se importa la copia desde la puesta en marcha y se borra el fichero. Después, `1795950000000_drop-legacy-tables` borra las tablas antiguas, pero se niega si tienen datos y aún no hay ninguna bóveda (una instalación que se actualiza de golpe sin haber pasado sus datos). Por eso la migración antigua de datos de ejemplo (`seed-demo-data`) quedó vacía: en una instalación nueva haría creer que hay datos sin pasar.
- **La huella del host SSH está fijada de antemano** en el propio workflow (no confianza-en-el-primer-uso desde el runner de GitHub), para no aceptar a ciegas la clave del servidor la primera vez que un runner efímero se conecta.

## Rigor de pruebas: bugs reales encontrados, no hipotéticos

Todo el CRUD se verificó de extremo a extremo con Playwright manejado directamente (sin usar un MCP de navegador), incluyendo altas y bajas con importes no redondos a propósito. Eso sacó a la luz varios bugs reales que con datos "bonitos" (números enteros redondos) habrían pasado desapercibidos:

1. **Validación HTML5 silenciosa**: los `<input type="number">` con `step` fijo (p. ej. `step={10}`) bloquean el envío del formulario si el importe no es múltiplo exacto del step — sin mostrar ningún error visible en la interfaz, el navegador simplemente no dispara el `submit`. Se corrigió a `step={0.01}` en todos los inputs de importe.
2. **CORS bloqueaba los borrados**: el plugin de CORS del backend no anunciaba `DELETE` en el preflight por defecto; hubo que declarar los métodos permitidos explícitamente.
3. **Content-Type en peticiones sin cuerpo**: el cliente HTTP del frontend mandaba siempre `Content-Type: application/json`, incluso en `DELETE` sin body — Fastify rechaza JSON vacío con ese header puesto. Se corrigió para solo enviarlo cuando hay cuerpo real.
4. **Acceso desde el móvil roto por *binding* de red**: el backend escuchaba solo en `127.0.0.1` y el frontend llamaba siempre a `localhost` — funcionaba en el Mac pero no desde ningún otro dispositivo. Se corrigió el *binding* a `0.0.0.0` y se cambió la resolución de la URL de la API a partir del host de la petición real.
5. **Los tests del backend se colaban en `dist/` y se ejecutaban por duplicado**: `tsc` compilaba también los `*.test.ts` al construir el proyecto, y `vitest` los recogía tanto desde `src/` como desde `dist/` — dos suites de integración corriendo en paralelo contra la misma base de datos de test, con fallos que parecían *flakiness* pero eran una carrera real entre dos procesos truncando las mismas tablas a la vez. Se corrigió con un `tsconfig.build.json` que excluye los tests solo del build, sin perder el type-check completo del proyecto.
6. **Vitest se colaba entre frontend y backend según desde dónde se lanzara**: sin una config de test propia por proyecto, subía a buscar el `vite.config.ts` más cercano — desde la raíz del repo recogía (y fallaba) los tests del backend por falta de `TEST_DATABASE_URL`; desde `backend/` heredaba por error la config de test del frontend (jsdom, setup files que no existen ahí). Cada proyecto tiene ahora su propia config de test acotada a su carpeta.
7. **Un reinicio de Postgres tumbaba el backend real entero**: el `Pool` de `pg` no tenía ningún listener de `'error'`; cuando el contenedor de Postgres se reinició durante una sesión de trabajo (para probar un cambio no relacionado), la conexión inactiva que el pool tenía abierta emitió un error no capturado que Node propaga como excepción y mata el proceso — el backend real se cayó de verdad, en directo, mientras se revisaba otra cosa. Se detectó al momento (el propio backend dejó de responder) y se corrigió añadiendo `pool.on("error", ...)` en `infrastructure/db/pool.ts`; verificado reproduciendo el mismo reinicio contra una base de datos de prueba aislada, antes y después del fix.
8. **Zoom automático al enfocar un input en móvil**: iOS Safari (y algunos Android) hacen zoom al enfocar cualquier campo con `font-size` computado por debajo de 16px, dejando la vista desplazada al desenfocar — reportado en el input de nombre del modal de Perfil, pero el `text-sm` (14px) de `inputClass` es compartido por prácticamente todos los formularios de la app, así que el bug existía en todos ellos por igual. Corregido con una regla global (no una clase) — `input, select, textarea { font-size: 16px }` bajo `@media (max-width: 640px)` en `index.css` — para cubrir también cualquier campo que no use `inputClass` y cualquiera que se añada más adelante. Al estar fuera de cualquier `@layer`, esta regla gana sobre la utilidad `text-sm` de Tailwind (que sí vive dentro de `@layer utilities`) pase lo que pase con la especificidad de selector — verificado con el font-size computado real del input en un viewport de 390px de ancho.

Además, comparar recuentos de filas antes/después de cada tanda de pruebas manuales destapó un bug del propio proceso de testing: un selector de Playwright poco específico (`.first()` sobre un botón con texto genérico) borró por error un dato real durante una prueba. Se detectó por la propia disciplina de verificación (no por casualidad), se comunicó explícitamente y solo se restauró tras confirmación — nunca se restauran datos financieros de forma automática sin que la persona lo pida.

**Cobertura automatizada actual** (además de la verificación manual de arriba): en el backend, casos de uso testeados contra un repositorio en memoria sin Postgres, más integración real vía `app.inject()` de Fastify contra una base de datos de test aislada (nunca la real — `createTestPool` se niega a arrancar si esa variable falta o coincide con la de producción); en el frontend, la lógica de dominio (cálculos financieros, parseo de extractos bancarios) y los formularios/pantallas más importantes con React Testing Library; y una suite E2E con Playwright (`e2e/`) que levanta backend + frontend + Postgres de test reales y prueba el camino feliz completo desde el navegador (crear cuenta, añadir/borrar gasto e ingreso con confirmación). Ver `.github/workflows/ci.yml` para cómo se orquesta todo, incluyendo el servicio Postgres efímero de los jobs de backend y E2E.

## Estructura del repositorio

```
src/
  domain/           tipos, cálculos financieros puros, la bóveda (vault.ts), calculadoras, extractos bancarios
  data/             cifrado (crypto.ts), cuenta (account.ts), sesión y clave (auth.ts), cliente HTTP, useFinancialData
  features/         una carpeta por pantalla; auth/ (entrar, crear cuenta, recuperar), cuenta/ (puesta en marcha,
                    «Tu cuenta»), publico/ (inicio, calculadoras, legales)
  components/       UI reutilizable (ConfirmProvider, Link, ...)
  router.ts         enrutado mínimo de las páginas públicas
  test/             setup de React Testing Library (jsdom, polyfills)
public/             manifiesto PWA, iconos, robots.txt, sitemap.xml, capturas de la página de inicio
backend/
  src/domain/       tipos + puertos
  src/application/  casos de uso de usuarios y bóvedas
  src/infrastructure/db/    migraciones, repositorios
  src/infrastructure/http/  servidor Fastify, rutas, token de sesión, scrypt
  src/scripts/      exportLegacy.ts (paso de las tablas antiguas a la bóveda)
  src/test/         pool de la BD de test
e2e/                suite Playwright de extremo a extremo (navegador real)
docker-compose.yml  Postgres local
```

## Qué añadiría con más tiempo

Ya hecho (estaba en esta lista, dejo constancia de qué era y cómo quedó): tests automatizados en las dos capas del backend y en dominio+componentes del frontend, suite E2E con Playwright en CI, CI de lint+test+build, backup automatizado de la base de datos, exportación de datos bajo demanda, y autenticación opcional por token. Lo que queda pendiente de verdad:

- **Páginas públicas prerenderizadas.** Hoy el inicio y las calculadoras se pintan en el navegador; Google las lee, pero prerenderizarlas en el build (como el portfolio) daría mejor posicionamiento y vista previa al compartirlas.
- **Multi-banco limitado a tres formatos.** La importación de extractos solo reconoce ING (`.xls`/`.xlsx`/`.csv`), Bankinter y BBVA (PDF); añadir un banco nuevo significa escribir un parser nuevo (el patrón ya está puesto, pero no es automático).
