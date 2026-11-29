# Backend — Rumbo

API (Node + TypeScript + Fastify) sobre Postgres para las cuentas de usuario y sus bóvedas cifradas. No sabe nada de
ingresos ni de gastos: los datos de cada persona llegan cifrados en su navegador y aquí solo se guardan (ver
«Cuentas y cifrado de extremo a extremo» en el ARCHITECTURE.md de la raíz).

## Arquitectura

```
src/
  domain/          tipos (User, Sealed, StoredVault) y puertos (UserRepository, VaultRepository)
  application/     casos de uso: users.ts (registro, entrar, recuperar, contraseña, borrar) y vaults.ts
  infrastructure/
    db/            pool de conexión, migraciones (node-pg-migrate), repositorios Postgres
    http/          servidor Fastify, rutas, token de sesión (HMAC), scrypt
  scripts/         exportLegacy.ts: datos de las tablas de antes de la bóveda, en formato de copia
  test/            pool de la BD de test
```

Rutas: `POST /auth/params`, `/auth/register`, `/auth/login`, `/auth/recovery-key`, `/auth/recover`,
`/auth/password`, `/auth/delete`; `GET` y `PUT /vault` (con versión: 409 si otro dispositivo guardó antes).

## Comandos

```bash
npm install
npm run migrate:up      # crea las tablas
npm run dev             # arranca con watch en http://localhost:3001
npm run build           # compila a dist/
npm run export-legacy -- copia.json   # una vez: saca los datos de antes de las cuentas
```

## Tests

Sin usar nunca la base de datos real:

- **Unitarios** (`application/*.test.ts`): casos de uso con repositorios en memoria.
- **Integración** (`infrastructure/http/server.test.ts`): servidor Fastify real vía `app.inject()` contra una base de
  datos de test aislada (`TEST_DATABASE_URL`). `src/test/testPool.ts` se niega a arrancar si esa variable falta o
  coincide con `DATABASE_URL`.

```bash
# una sola vez: crear la base de test y aplicarle las migraciones
psql "$DATABASE_URL" -c "CREATE DATABASE salud_financiera_test"
npm run test:migrate

npm test
```

## Variables de entorno (`.env`, ignorado por git)

Ver `.env.example`: `DATABASE_URL`, `PORT`, `SESSION_SECRET` (obligatoria, 32 caracteres o más) y
`TEST_DATABASE_URL`.
