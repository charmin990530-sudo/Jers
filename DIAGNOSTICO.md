# DIAGNÓSTICO — By Jers

Fecha: 2026-11-30
Rama: `refactor/separacion-front-back`
Tag del estado recibido: `antes-del-refactor`
Respaldo: `../backup-ecommerce-original` (sin `node_modules`, `dist` ni `.angular`; incluye `.git` y `output/`)

> Este documento es de solo lectura sobre el código. No se cambió lógica, rutas, contratos ni esquema.

## 1. Stack detectado

| Capa | Tecnología | Versión / nota |
|---|---|---|
| Runtime | Node.js | 22.23.5 |
| Gestor | npm | 12.2.3, lockfile por proyecto |
| Frontend | Angular (standalone + signals) | 20.3.x |
| Frontend | TypeScript | 5.9.x |
| Frontend | SCSS + SweetAlert2 + Fontsource | — |
| Frontend tests | Karma + Jasmine + ChromeHeadless | 100 specs |
| Backend | Express (ESM) | 4.19.x |
| Backend | Mongoose / MongoDB | 8.24.x |
| Backend | Zod | 4.x (validación de entrada) |
| Backend | JWT + bcryptjs | cookie `token`, CSRF por cookie |
| Backend | Helmet, express-rate-limit | CSP y límites |
| Backend | Redis | opcional (`REDIS_ENABLED=false` hoy) |
| Backend | Sentry + Nodemailer | monitoreo y correo |
| Backend tests | Jest + Supertest + mongodb-memory-server | 389 tests |
| Backend lint | ESLint 10 (flat config) | — |
| Base de datos | MongoDB local | `mongod` activo, base `by-jers` |
| Deploy | Vercel, dos proyectos | frontend estático + backend serverless |

## 2. Mapa de carpetas actual

```
.
├── backend/                 API Express + serverless handler
│   ├── api/index.js         entrada Vercel (importa src/app.js)
│   ├── src/
│   │   ├── config/          env.js, db.js
│   │   ├── controllers/     auth, productos, carrito, pedidos, admin, usuarios, contacto, privacidad
│   │   ├── data/            makeup-rules.json (copia del frontend)
│   │   ├── http/            static-site.js (sirve el build del frontend)
│   │   ├── middleware/      auth, validación, seguridad, errores, rate-limit stores
│   │   ├── models/          User, Product, Category, Brand, Cart, Order, Contact, DataRequest, Game*
│   │   ├── routes/          auth, products, cart, orders, users, admin, contact, studio
│   │   ├── seeds/           seed.js
│   │   ├── services/        reglas de negocio, dinero, inventario, correo, rewards
│   │   └── utils/
│   ├── tests/               29 suites Jest
│   ├── scripts/             crear-admin, auditorías
│   ├── thunder-tests/       colección manual de API
│   ├── vercel.json
│   └── .env / .env.example  (.env real ignorado por git)
├── frontend/                Angular
│   ├── src/app/
│   │   ├── core/            guards + ApiService centralizado
│   │   ├── pages/           public, private, admin
│   │   ├── routes/          public, private, admin, legacy
│   │   └── shared/          componentes, directivas, utils, data
│   ├── src/styles/
│   ├── public/              img, video, licenses
│   ├── scripts/             configure-build.mjs, test.mjs
│   ├── angular.json
│   └── vercel.json
├── docs/                    documentación de generación de assets + assets fuente
├── audit/                   5 informes de auditorías anteriores
├── output/                  renders y evidencias (366 MB, ignorado por git)
├── third_party/             licencia y extracto de Dollmaker
├── scripts/                 12 scripts de raíz (dev, video, auditoría, systemd)
├── .github/workflows/ci.yml CI monorepo
├── .gitleaks.toml
├── THIRD_PARTY_NOTICES.md
├── .vercelignore            configuración de raíz (heredada)
└── .vercel/ .playwright-cli/ estado local ignorado
```

## 3. Proyectos, manifiestos y configuraciones duplicadas o fuera de lugar

- **No hay `package.json` en la raíz** (se eliminó en el estado recibido). Cada proyecto tiene su manifiesto y lock.
- `frontend/angular.json` conserva el nombre de proyecto **`angular`** y la salida `dist/angular/browser`; es un nombre heredado de cuando vivía en `frontend/angular/`.
- `backend/eslint.config.js` ignora rutas `frontend/...` que ya no existen desde `backend/`.
- `.vercelignore` de la raíz sigue describiendo el monorepo; cada proyecto tiene el suyo (`frontend/.vercelignore`, `backend/.vercelignore`).
- `scripts/deployment-audit.test.mjs` es un test de raíz que lee `frontend/vercel.json` y ambos `makeup-rules.json`; el CI lo ejecuta.
- `scripts/preparar-estatico.mjs` compila el frontend desde la raíz.
- `scripts/preparar-video-boutique.mjs` y `render-boutique*.py` generan assets del frontend desde `output/`.
- `scripts/instalar-autoinicio.mjs` + `by-jers-dev.service` instalan un systemd de usuario para el backend.
- `docs/`, `audit/`, `third_party/` y `output/` no pertenecen a ninguno de los dos proyectos.

## 4. Código compartido o acoplado entre frontend y backend

| Acoplamiento | Ubicación | Riesgo |
|---|---|---|
| Ruta relativa al build del frontend | `backend/src/http/static-site.js` → `../../../frontend/dist/angular/browser` | El backend no arranca como proyecto aislado si esa carpeta no existe. Debe ser `STATIC_DIR` explícito o desactivarse. |
| Tests que asumen `node_modules` de la raíz | `backend/tests/env-production.test.js` (`cwd: ../..`), `backend/tests/security-privacy.test.js` (`../../node_modules/jsonwebtoken`) | **2 tests fallan hoy** al instalar por proyecto. |
| Reglas de maquillaje duplicadas | `backend/src/data/makeup-rules.json` y `frontend/src/app/shared/data/makeup-rules.json` | Duplicación intencional; un test de raíz exige que sean iguales. |
| CI que compila ambos | `.github/workflows/ci.yml` | Referencia `scripts/deployment-audit.test.mjs` de la raíz. |
| Proxy de desarrollo | `frontend/proxy.conf.json` → `http://127.0.0.1:3000` | Correcto para dev; no afecta producción. |
| Cliente API | `frontend/src/app/core/services/api.service.ts` | Ya está centralizado: usa `window.API_BASE_URL`, meta `api-base-url` o el mismo origen. |

No hay imports directos de código fuente entre `frontend/src` y `backend/src`.

## 5. Valores hardcodeados

| Valor | Dónde | Observación |
|---|---|---|
| WhatsApp `573114333561` | `frontend/src/app/app.ts`, `home.html`, `contacto.html` | El backend ya lo lee de `WHATSAPP_NUMBER`; el frontend no. |
| `http://localhost:3000/api` | `api.service.ts` (fallback) | Solo se usa si no hay origen ni meta; aceptable, pero conviene documentarlo. |
| `http://localhost:3000`, `localhost:4200` | `backend/src/config/env.js`, `.env.example` | Defaults de desarrollo. |
| `dist/angular/browser` | `frontend/vercel.json`, `backend/src/http/static-site.js`, scripts | Ruta de build con nombre heredado. |
| Puertos 3000 / 4200 | `.env.example`, `proxy.conf.json` | Consistentes. |
| Costos de envío/IVA | `.env` (`SHIPPING_*`, `TAX_RATE_BP`) | Ya externalizados. |

**Secretos:** no hay claves reales versionadas. `backend/.env`, `backend/.env.admin-acceso.json` y `backend/.env.atlas-provisioning.json` están ignorados por git. Solo se versiona `backend/.env.example` con valores falsos.

## 6. Variables de entorno

**Backend (usadas en `src/`, `scripts/` y `api/`):**
`NODE_ENV`, `HOST`, `PORT`, `MONGODB_URI`, `MONGO_MAX_POOL_SIZE`, `MONGO_SERVER_SELECTION_TIMEOUT_MS`, `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_EXPIRES_IN`, `JWT_COOKIE_NAME`, `SESSION_EXPIRES_IN`, `REMEMBER_ME_EXPIRES_IN`, `ADMIN_SESSION_EXPIRES_IN`, `FRONTEND_URL`, `FRONTEND_ALLOWED_ORIGINS`, `API_ORIGIN`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `TRUST_PROXY_HOPS`, `RATE_LIMIT_*`, `AUTH_RATE_LIMIT_*`, `CONTACT_RATE_LIMIT_*`, `REDIS_*`, `RATE_LIMIT_STORE`, `CSP_*`, `SENTRY_*`, `EMAIL_*`, `SMTP_*`, `WHATSAPP_NUMBER`, `SHIPPING_COST`, `SHIPPING_FREE_FROM`, `TAX_RATE_BP`, `SERVE_STATIC`, `STATIC_DIR`, `HEALTH_DETAIL_TOKEN`, `FAIL_FAST_ON_DB_ERROR`, `SECRETS_FROM_ENV`, `SEED_*`, `VERCEL*`, `CF_PAGES`, `HEROKU_REGION`, `AUDIT_*`, `CHROME_BIN`, `JEST_WORKER_ID`.

**Frontend:**
- `PUBLIC_API_URL` en build (`frontend/scripts/configure-build.mjs` inyecta `<meta name="api-base-url">`).
- `window.API_BASE_URL` en runtime (opcional).
- Sin `.env` de frontend; no hay secretos en el bundle.

## 7. Archivos grandes, duplicación y código muerto

Archivos con más responsabilidad (líneas):

| Archivo | Líneas |
|---|---|
| `backend/src/controllers/orderController.js` | 613 |
| `backend/src/app.js` | 551 |
| `backend/src/controllers/adminController.js` | 483 |
| `backend/src/controllers/authController.js` | 454 |
| `backend/src/middleware/validation.js` | 446 |
| `backend/src/seeds/seed.js` | 441 |
| `backend/src/config/env.js` | 336 |
| `frontend/src/app/pages/public/home/home.scss` | 765 |
| `frontend/src/app/pages/public/looks/looks.scss` | 453 |
| `frontend/src/app/app.scss` | 452 |
| `frontend/src/app/core/services/api.service.ts` | 433 |

Duplicación conocida:
- `makeup-rules.json` en ambos proyectos (contrato compartido; se valida por test).
- Reglas de UI/estilos repetidas entre páginas (SCSS de home, looks, admin).
- Configuración de Vercel y `.vercelignore` por proyecto (correcto, no duplicado).

Código muerto / a confirmar:
- `backend/src/utils/validar-subruta.js` solo lo usan `backend/api/index.js` y su test: **vivo**.
- `backend/scripts/audit-studio.mjs` y `backend/thunder-tests/`: herramientas manuales, no se ejecutan en CI.
- `frontend` no tiene script de **lint** (solo `typecheck`): hueco de calidad, no código muerto.
- `audit/` contiene informes históricos; no los importa nadie.
- `docs/history/README-before-separation.md` es histórico.
- `output/` es todo generado (ignorado).

Dependencias: no se detectaron imports de dependencias declaradas sin uso en el análisis estático; falta una pasada con herramienta dedicada (p. ej. `depcheck`) antes de borrar nada.

## 8. Cómo se ejecuta hoy

```bash
# Backend (requiere MongoDB y backend/.env)
cd backend
npm ci
npm run dev            # http://127.0.0.1:3000

# Frontend (proxy /api -> 3000)
cd frontend
npm ci
npm start              # http://localhost:4200

# Pruebas
cd backend && NODE_ENV=test JWT_SECRET=... npm test
cd frontend && npm test

# Build de producción del frontend
cd frontend && npm run build
```

- El backend puede servir el build del frontend solo si `SERVE_STATIC=true`; por defecto está apagado.
- En Vercel son **dos proyectos**: el frontend sirve `dist/angular/browser`; el backend expone `backend/api/index.js` con rewrites `/api/*`.
- Orden local: MongoDB → backend → frontend.

## 9. Funcionalidades

**Públicas:** bienvenida (`/`), tienda (`/tienda`), estudio de maquillaje (`/estudio`), catálogo por categoría (`/catalogo/:slug`), producto (`/producto/:id`), carrito (`/carrito`), login (`/login`), registro (`/register`), recuperar (`/recuperar`), reset (`/reset-password`), lookbook (`/looks`), contacto (`/contacto`).

**Privadas (sesión):** checkout, pedidos, perfil, mis datos (exportar/eliminar), direcciones.

**Admin (rol admin):** dashboard, productos, pedidos, usuarios, categorías, marcas, contactos, solicitudes de datos.

**API (`/api`):**

| Grupo | Endpoints |
|---|---|
| Salud | `GET /health` |
| Productos | `GET /products`, `/products/featured`, `/products/promociones`, `/products/categorias`, `/products/marcas`, `/products/buscar`, `/products/categoria/:slug`, `/products/:id` |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `GET /auth/csrf`, `/auth/me`, `/auth/data-requests`; `POST /auth/data-export`, `/auth/data-requests`, `/auth/addresses`; `PATCH /auth/profile`, `/auth/password`, `/auth/addresses/:addressId`; `DELETE /auth/addresses/:addressId` |
| Carrito | `GET /cart`, `POST /cart`, `PATCH /cart/:itemId`, `DELETE /cart/:itemId`, `DELETE /cart` |
| Pedidos | `POST /orders`, `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id/cancelar` |
| Usuarios (admin) | `GET /users`, `GET /users/:id`, `PATCH /users/:id/role`, `PATCH /users/:id/toggle-active`, `DELETE /users/:id` |
| Admin | `GET /admin/dashboard`, `/admin/solicitudes-datos`, `/admin/productos`, `/admin/categorias`, `/admin/marcas`, `/admin/pedidos`, `/admin/pedidos/:id`, `/admin/contactos`; `PATCH /admin/pedidos/:id`, `/admin/contactos/:id`, `/admin/solicitudes-datos/:id`; CRUD de productos, categorías y marcas; `GET /admin/categorias/:id/check-products`, `/admin/marcas/:id/check-products` |
| Contacto | `POST /contact` |
| Estudio | `GET /studio/products`, `/studio/rewards`; `POST /studio/attempts`, `/studio/attempts/:id/complete`; `PATCH /studio/attempts/:id/step` |

## 10. Riesgos para la separación

1. **Estado inicial sucio:** el repo llegó con 199 cambios sin commitear (separación a medias). Se guardó como commit `b8799ad` y en el respaldo; no se perdió nada.
2. **Dos tests ya fallan** por rutas al `node_modules` de la raíz. No son regresiones del refactor: son consecuencia de la separación incompleta.
3. **Acoplamiento de `static-site.js`:** el backend depende de una ruta relativa al frontend. Hay que decidir si se elimina el modo estático o se configura solo por `STATIC_DIR`.
4. **Base de datos real:** `backend/.env` apunta a datos reales. No se deben correr seeds, resets ni pruebas de escritura contra esa base.
5. **Secretos:** `.env` y dos JSON de credenciales están en disco e ignorados. No se moverán ni se versionarán; si se separan los repos, hay que definir cómo se inyectan en cada deploy.
6. **Vercel:** los dos proyectos ya tienen configuración propia; hay que verificar que los dominios y `PUBLIC_API_URL` sigan iguales tras mover archivos.
7. **CI de raíz:** si el repo se parte en dos, el workflow actual deja de aplicar; hay que decidir si se duplica o se mantiene un monorepo con dos carpetas.
8. **Assets generados:** `output/` (366 MB) no se versiona; los videos e imágenes finales viven en `frontend/public`. No se deben borrar sin confirmar.
9. **Nombre `angular`:** cambiarlo a `by-jers` implica tocar `angular.json`, `vercel.json`, scripts y la ruta del build; es cosmético pero mejora claridad.
10. **Sin lint de frontend:** conviene añadirlo antes de la auditoría final para cumplir “lint OK”.

## 11. Conclusión

La separación **ya está empezada y es viable**: el frontend es Angular puro, el backend es Express puro y el cliente API ya está centralizado. Lo que falta es cerrar los acoplamientos (ruta estática, tests, scripts de raíz), ordenar los archivos que no pertenecen a ninguno de los dos proyectos y dejar un contrato de despliegue claro. No hace falta reescribir la lógica.
