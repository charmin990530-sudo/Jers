# BASELINE — cómo funciona By Jers antes del refactor

Fecha: 2026-11-30
Commit base: `b8799ad` (checkpoint del estado recibido)
Rama: `refactor/separacion-front-back`
Respaldo: `../backup-ecommerce-original`

> Todo lo de abajo se ejecutó sobre el árbol de trabajo tal como llegó. Los fallos que aparecen aquí **ya existían**; no son regresiones del refactor.

## 1. Instalación desde cero

| Proyecto | Comando | Resultado |
|---|---|---|
| Backend | `cd backend && npm ci --no-audit --no-fund` | OK (exit 0) |
| Frontend | `cd frontend && npm ci --no-audit --no-fund` | OK (exit 0) |

Nota: npm 12 bloquea post-install scripts no aprobados (`mongodb-memory-server`, `esbuild`, `lmdb`, `msgpackr-extract`, `@parcel/watcher`). Aun así los tests y el build funcionaron porque los binarios ya estaban en caché. En un clon limpio habría que aprobar esos scripts (`npm install-scripts approve`) o fijar la política en `.npmrc`.

## 2. Lint y typecheck

| Proyecto | Comando | Resultado |
|---|---|---|
| Backend | `npm run lint` | **OK**, sin errores |
| Frontend | `npm run typecheck` | **OK**, sin errores |

El frontend **no tiene script de lint** (solo `typecheck`). Es un hueco previo, no un fallo del refactor.

## 3. Tests

### Backend

```bash
cd backend
NODE_ENV=test JWT_SECRET=test-secret-key-for-ci-pipeline-only-not-for-production-use-1234567890 npm test
```

Resultado real:

```
Test Suites: 2 failed, 27 passed, 29 total
Tests:       2 failed, 387 passed, 389 total
Time:        111.301 s
```

Fallos **preexistentes**, ambos por asumir el `node_modules` de la raíz:

1. `tests/env-production.test.js` — lanza un hijo con `cwd: ../..` e importa `supertest` desde la raíz; ya no existe `./node_modules/supertest`.
2. `tests/security-privacy.test.js` — importa `../../node_modules/jsonwebtoken/index.js`; esa ruta ya no existe.

Causa: la separación quedó a medias. Al instalar por proyecto, esas rutas deben apuntar a `backend/node_modules` o resolverse con `import`.

### Frontend

```bash
cd frontend && npm test
```

Resultado real:

```
Executed 100 of 100 SUCCESS (0.677 secs / 0.599 secs)
```

Advertencia no bloqueante: Karma registra `404: /base/media/manrope-latin-wght-normal.woff2` (fuente de Fontsource). Los 100 tests pasan.

## 4. Build de producción

```bash
cd frontend && npm run build
```

Resultado: **OK**. Salida en `frontend/dist/angular/browser` (20 MB). No hay warnings graves de compilación.

El backend no tiene paso de build (ESM directo).

## 5. Arranque real

| Servicio | Comando | Resultado |
|---|---|---|
| MongoDB | servicio del sistema | activo (`mongod`) |
| Backend | `cd backend && npm start` | escucha en `127.0.0.1:3000`; `database=connected`, `redis=disabled` |
| Frontend | `cd frontend && npx ng serve --port 4300` | escucha en `127.0.0.1:4300`; proxy `/api` → 3000 |

`GET /api/health`:

```json
{"success":true,"message":"API By Jers funcionando","timestamp":"...","environment":"development","database":"connected","redis":"disabled","configured":true}
```

Con `SERVE_STATIC=false` (valor por defecto), `GET /` en el backend responde **404 JSON**. Es el comportamiento esperado: el sitio lo sirve Angular por separado.

## 6. Smoke test

Script: `scripts/smoke-test.mjs` (Node 22, sin dependencias).

```bash
# Solo API
node scripts/smoke-test.mjs

# API + frontend
FRONTEND_URL=http://127.0.0.1:4300 node scripts/smoke-test.mjs
```

Resultado real (API + frontend): **24/24 comprobaciones OK**.

| Comprobación | Resultado |
|---|---|
| `GET /api/health` | 200, `success:true`, DB conectada |
| `GET /api/products?limit=2` | 200, 2 productos, total 16 |
| `GET /api/products/featured` | 200, 8 destacados |
| `GET /api/products/promociones` | 200, 6 promociones |
| `GET /api/products/categorias` | 200, 6 categorías |
| `GET /api/products/marcas` | 200, 6 marcas |
| `GET /api/products/buscar?q=labial` | 200, 3 resultados |
| `GET /api/products/categoria/rostro` | 200, 3 productos |
| `GET /api/products/:id` | 200, producto correcto |
| `GET /api/studio/products` | 200, 5 productos |
| `GET /api/auth/csrf` | 200, token emitido |
| `GET /api/cart` sin sesión | 401 `UNAUTHENTICATED` |
| `GET /api/orders` sin sesión | 401 `UNAUTHENTICATED` |
| `GET /api/no-existe` | 404 JSON `NOT_FOUND` |
| Rutas del frontend (`/`, `/tienda`, `/catalogo/maquillaje`, `/carrito`, `/login`, `/register`, `/contacto`, `/looks`, `/estudio`, `/admin`) | 200 HTML en todas |

Las pruebas autenticadas (`SMOKE_EMAIL` / `SMOKE_PASSWORD`) y de admin **no se ejecutaron** contra la base real para no escribir datos. La suite Jest cubre login, carrito, pedidos y admin con `mongodb-memory-server`.

## 7. Navegador real

Playwright (Firefox, porque el CLI no encontraba Chrome del sistema) sobre `http://127.0.0.1:4300`:

- `/` → “Bienvenida al universo By Jers”
- `/tienda` → “By Jers | Belleza y cuidado capilar”
- `/catalogo/maquillaje` → “Catálogo | By Jers”
- `/producto/6acee6a7cb5c89a65f14b228` → “Producto | By Jers”
- `/carrito`, `/login`, `/register`, `/contacto`, `/looks`, `/estudio` → títulos correctos
- `/admin` y `/perfil` → redirigen a login (protección de sesión)
- **0 errores de consola** en las rutas visitadas

## 8. Lo que ya estaba roto (no confundir con regresiones)

1. **2 tests de backend** fallan por rutas al `node_modules` de la raíz (detalle arriba).
2. **Frontend sin lint**: no existe script.
3. **Karma 404 de una fuente** (`manrope-latin-wght-normal.woff2`), sin impacto en los tests.
4. **`npm ci` bloquea post-install scripts** con npm 12; funciona por caché, pero un clon limpio necesita aprobarlos.
5. **`GET /` del backend da 404** con `SERVE_STATIC=false`; es intencional.
6. **Ruta estática acoplada**: si se activa `SERVE_STATIC=true`, el backend busca `frontend/dist/angular/browser` por ruta relativa. Un backend aislado no la tendría.

## 9. Criterio de aceptación

Al terminar el refactor deben cumplirse, como mínimo:

- `npm ci`, lint, typecheck, tests y build de cada proyecto pasan por separado.
- El smoke test da **24/24** (o más) contra el backend y el frontend levantados.
- Los 2 tests que hoy fallan pasan.
- `GET /api/health` responde 200 con DB conectada.
- Las 10 rutas del frontend cargan con 0 errores de consola.
- Ningún secreto versionado y `git status` limpio.

## 10. Evidencia guardada

- `DIAGNOSTICO.md` — mapa y riesgos.
- `BASELINE.md` — este documento.
- `scripts/smoke-test.mjs` — criterio repetible.
- Salidas crudas de esta corrida en `/tmp/opencode/` (`npm-ci-*.log`, `lint-backend.log`, `test-*.log`, `build-frontend.log`, `smoke-*.log`, `backend-run.log`, `ngserve.log`). Son temporales, no se versionan.
