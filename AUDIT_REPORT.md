# AUDIT_REPORT — By Jers (frontend + backend)

## 1. Resumen de arquitectura

- **Frontend:** Angular 20, TypeScript, RxJS, Angular Router, Karma/Jasmine, ESLint + Angular ESLint. Build de producción en `frontend/dist/angular/browser`.
- **Backend:** Node.js 22, Express 4, MongoDB/Mongoose, JWT en cookie HttpOnly, CSRF con doble envío, Zod, Helmet, CORS, rate limiting, Sentry opcional, Nodemailer, Redis opcional.
- **Comunicación:** frontend consume la API por `core/services/api.service.ts`; en desarrollo usa proxy Angular a `http://127.0.0.1:3000`; en producción usa `PUBLIC_API_URL`.
- **Despliegue:** Vercel por proyecto (`frontend/` y `backend/`) y Docker Compose para desarrollo local.
- **Pruebas:** backend 390 (Jest + Supertest + MongoDB en memoria), frontend 100 (Karma + Chrome Headless), smoke test de aceptación 24 comprobaciones.

## 2. Rama y alcance

- Rama de auditoría: `audit/cleanup`
- Base auditada: `refactor/separacion-front-back`
- No se modificó el esquema de base de datos ni los contratos públicos de la API, salvo la corrección de seguridad documentada abajo.

## 3. Archivos y código eliminado o ajustado

### Eliminado (con evidencia)

- Export por defecto duplicado de `connectDB` en `backend/src/config/db.js`: solo se usa el export nombrado `connectDB`.
- Export no usado `Challenge` en `frontend/src/app/pages/public/estudio/makeup-state.ts`.
- Export no usado `validOption` en el mismo archivo (la función sigue siendo interna).

### No eliminado por duda (anotado como "requiere revisión")

- `backend/scripts/audit-browser.mjs`, `audit-fixture.mjs`, `audit-studio.mjs`: herramientas manuales de auditoría E2E, no referenciadas por npm.
- `backend/scripts/instalar-autoinicio.mjs`: utilidad manual de systemd.
- `frontend/scripts/abrir-con-gpu.mjs` y `preparar-video-boutique.mjs`: utilidades manuales de render/video.

### Dependencias

- `npm audit --omit=dev`: 0 vulnerabilidades en frontend y backend.
- `knip` detectó dependencias no declaradas directamente, pero son transitivas o de configuración:
  - `@jest/globals` (proporcionada por Jest)
  - `@eslint/js` (proporcionada por ESLint)
  - `@angular-eslint/builder` (usada por `angular.json`)
  - `@fontsource-variable/*` (usadas desde `styles.scss`)
- `depcheck` marcó como no usadas dependencias del CLI/build de Angular (`@angular/build`, `@angular/compiler-cli`, `karma`, etc.), pero son usadas por `ng build/test`; no se eliminaron.
- `tslib` se conserva por compatibilidad con el compilador de Angular.

## 4. Duplicados detectados

- `makeup-rules.json` está duplicado intencionalmente entre backend y frontend; el contrato se verifica con `scripts/deployment-audit.test.mjs`.
- `jscpd` detectó 40 clones (617 líneas, 3.30%; 4354 tokens, 2.74%).
- Clones más relevantes:
  - `frontend/src/app/pages/public/catalogo/catalogo.ts` ↔ `home.ts` y `looks.ts`
  - `frontend/src/app/pages/public/catalogo/catalogo.scss` ↔ `home.scss`
- Decisión: no se refactorizaron automáticamente para no cambiar comportamiento; se documentan para una refactorización posterior.

## 5. Problemas encontrados y corregidos

### Críticos / altos

1. **Login en producción devolvía 403 por origen.**  
   `originGuard` rechazaba cualquier petición con `sec-fetch-site: cross-site`, aunque el origen estuviera en `FRONTEND_ALLOWED_ORIGINS`. En producción frontend y API son orígenes distintos, por lo que el login fallaba.  
   **Corrección:** se eliminó ese rechazo prematuro y se mantiene la validación por lista de orígenes.

2. **Idempotencia de pedidos bajo concurrencia.**  
   Dos peticiones simultáneas con la misma `Idempotency-Key` podían devolver `409` en lugar de `200` con el pedido ya creado.  
   **Corrección:** la segunda petición espera a que aparezca el pedido creado por la primera y lo devuelve.

3. **Rutas SPA en Vercel devolvían 404.**  
   `cleanUrls: true` impedía el fallback de Angular.  
   **Corrección:** se desactivó `cleanUrls` en `frontend/vercel.json`.

4. **Desarrollo local con cookies cross-port.**  
   `npm start` no usaba el proxy de Angular, por lo que el navegador trataba la cookie CSRF como cross-site.  
   **Corrección:** `npm start` ahora usa `proxy.conf.json`.

### Medios

5. **Regex inválido en el campo de teléfono de contacto.**  
   El patrón `[\d\s\-+()]{7,20}` no era válido con el flag `v` de Angular y generaba un error de consola.  
   **Corrección:** se cambió a `[\d\s\-\+\(\)]{7,20}`.

6. **Backend no documentaba varias variables de entorno.**  
   Faltaban `MONGO_MAX_POOL_SIZE`, `MONGO_SERVER_SELECTION_TIMEOUT_MS`, `EMAIL_ENABLED` y `SENTRY_TRACES_SAMPLE_RATE`.  
   **Corrección:** se añadieron a `backend/.env.example`.

### Bajos

7. **Contacto sin número ni correo visibles.**  
   Se añadió WhatsApp `311 433 35 61` y correo `charmin990530@gmail.com` en el pie y en la página de contacto.

8. **Backend no exponía `/health` corto.**  
   Se añadió el alias `/health` además de `/api/health`.

9. **Backend asumía la ruta del build del frontend.**  
   `static-site.js` ya no busca `../../../frontend/dist/angular/browser`; requiere `STATIC_DIR` explícito.

10. **Dos tests del backend dependían del `node_modules` de la raíz.**  
    Se corrigieron para usar el proyecto backend.

## 6. Problemas detectados y no corregidos (decisión para el usuario)

1. **Nombre interno de Angular:** el proyecto sigue llamándose `angular` y publica en `dist/angular/browser`. Cambiarlo requiere tocar Vercel, Docker y documentación.
2. **Número de WhatsApp hardcodeado** en `app.ts`, `home.html` y `contacto.html`.
3. **`docker-compose.yml` es de desarrollo:** MongoDB sin autenticación y `COOKIE_SECURE=false`.
4. **npm 12 bloquea scripts de instalación** de dependencias nativas; en un clon limpio puede hacer falta `npm install-scripts approve`.
5. **Advertencia de Karma:** `404: /base/media/manrope-latin-wght-normal.woff2`, no bloqueante.
6. **40 clones de código** detectados por `jscpd`; se documentan, no se refactorizaron automáticamente.
7. **Scripts manuales no referenciados por npm** (`audit-*`, `instalar-autoinicio`, `abrir-con-gpu`, `preparar-video-boutique`) se conservan como herramientas.
8. **Frontend usa `any` en varios puntos**; ESLint lo tiene desactivado para no mezclar un refactor de tipos con esta auditoría.
9. **Fallback `http://localhost:3000/api`** en `ApiService` solo aplica si no hay `location.origin` (caso de pruebas/SSR), no en navegador normal.

## 7. Resultado de pruebas

| Flujo / medición | Resultado | Evidencia |
|---|---|---|
| Backend lint | OK | `npm run lint` |
| Backend tests | 390/390 | Jest + Supertest + MongoDB en memoria |
| Frontend lint | OK | `npm run lint` |
| Frontend typecheck | OK | `tsc -p ...` |
| Frontend tests | 100/100 | Karma + Chrome Headless |
| Frontend build | OK, 20 MB | `npm run build` |
| Smoke test local | 24/24 | `scripts/smoke-test.mjs` |
| Smoke test producción | 24/24 | Vercel frontend + backend |
| Login producción | OK | Playwright, POST `/api/auth/login` 200 |
| Carrito y checkout E2E | OK | Playwright, pedido creado y visible en `/pedidos` |
| Admin E2E | OK | Playwright, `/admin` carga sin errores |
| Rutas frontend en navegador | 10 rutas, 0 errores | Playwright + consola |
| Gitleaks | 0 fugas | 149 commits escaneados |
| `npm audit --omit=dev` | 0 vulnerabilidades | frontend y backend |
| Docker Compose | 3 servicios healthy | Mongo, backend, frontend |
| Instalación limpia | OK | `git archive` + `npm ci` en copias temporales |

## 8. Comandos para instalar, levantar y probar

### Local

```bash
cd backend && npm ci && cp .env.example .env
cd frontend && npm ci
```

```bash
# Terminal 1
cd backend && npm run dev

# Terminal 2
cd frontend && npm start
```

```bash
API_URL=http://127.0.0.1:3000 FRONTEND_URL=http://127.0.0.1:4300 \
  node scripts/smoke-test.mjs
```

### Docker

```bash
cp .env.example .env
docker compose up --build
```

### Calidad

```bash
cd backend && npm run lint && npm test
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
node --test scripts/deployment-audit.test.mjs
```

### Seguridad

```bash
docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:latest \
  detect --source=/repo --config=/repo/.gitleaks.toml --redact
```

## 9. Mejoras recomendadas a futuro

1. Rotar cualquier credencial que haya salido del equipo.
2. Decidir si se renombra el proyecto Angular `angular` → `by-jers`.
3. Mover el número de WhatsApp a configuración si va a cambiar por campaña.
4. Endurecer Compose con usuario/contraseña de Mongo si se usa fuera de local.
5. Añadir el smoke test a CI con MongoDB de servicio y servidores levantados.
6. Corregir el 404 de la fuente Manrope en Karma.
7. Tipar gradualmente los `any` del frontend.
8. Refactorizar los 40 clones detectados por `jscpd`.
9. Declarar directamente `@jest/globals` y `@eslint/js` en devDependencies.

## 10. Verificación final

- Gitleaks: 0 fugas.
- `npm audit --omit=dev`: 0 vulnerabilidades.
- Backend: 390/390 tests.
- Frontend: 100/100 tests, lint y typecheck en verde.
- Smoke: 24/24 local y 24/24 producción.
- Playwright: 10 rutas sin errores de consola.
- Flujo E2E verificado: login, carrito, checkout, pedido creado, historial y panel admin.
- Despliegue verificado:
  - Frontend: https://byjers-juanda5.vercel.app
  - Backend: https://byjers-api.vercel.app
