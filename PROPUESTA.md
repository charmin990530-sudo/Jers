# PROPUESTA DE ARQUITECTURA — separación frontend / backend

Estado: **pendiente de aprobación**. No se movió ni borró nada todavía (solo se crearon `DIAGNOSTICO.md`, `BASELINE.md` y `scripts/smoke-test.mjs`).

## 1. Estructura final propuesta

```
by-jers/
├── frontend/
│   ├── src/                     Angular (core, pages, routes, shared)
│   ├── public/                  imágenes, video, licencias
│   ├── docs/                    generación de avatar y boutique + assets fuente
│   ├── scripts/                 build, test, video, vista previa GPU
│   ├── third_party/dollmaker/   licencia y procedencia
│   ├── Dockerfile               multi-stage: build Angular + nginx
│   ├── .dockerignore
│   ├── .env.example             PUBLIC_API_URL
│   ├── angular.json
│   ├── package.json
│   ├── README.md
│   └── vercel.json
├── backend/
│   ├── api/index.js             entrada serverless de Vercel
│   ├── src/                     config, controllers, middleware, models, routes, services, utils, data
│   ├── tests/                   Jest + Supertest + mongodb-memory-server
│   ├── scripts/                 crear-admin, auditorías, systemd local
│   ├── thunder-tests/           colección manual de API
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── .env.example
│   ├── package.json
│   ├── README.md
│   └── vercel.json
├── scripts/                     SOLO aceptación: smoke-test.mjs y deployment-audit.test.mjs
├── _revisar/                    material histórico o generado que no se borra
├── .github/workflows/ci.yml
├── .gitignore
├── .gitleaks.toml
├── docker-compose.yml
├── README.md
├── DIAGNOSTICO.md
├── BASELINE.md
└── AUDITORIA.md                 se genera al final
```

**Excepciones conscientes a “raíz solo con frontend/ y backend/”:**
- `scripts/` queda con **dos** pruebas de aceptación que cruzan ambos proyectos. El propio documento pide `scripts/smoke-test.sh`; separarlo en dos rompería la comparación antes/después.
- `.github/`, `.gitignore`, `.gitleaks.toml` son infraestructura del repo, no proyectos.
- `DIAGNOSTICO.md`, `BASELINE.md` y `AUDITORIA.md` son entregables pedidos.
- `_revisar/` es la zona de cuarentena que pide el documento.

Si prefieres cero excepciones, la alternativa es mover el smoke test a `backend/scripts/` y el contrato de despliegue a `frontend/scripts/`, aceptando que ya no hay un único comando de aceptación.

## 2. Ubicación actual → ubicación nueva

| Actual | Nueva | Acción |
|---|---|---|
| `frontend/` | `frontend/` | se queda; se ordena |
| `backend/` | `backend/` | se queda; se ordena |
| `docs/AVATAR-GENERACION.json` | `frontend/docs/AVATAR-GENERACION.json` | `git mv` |
| `docs/BOUTIQUE-GENERACION.json` | `frontend/docs/BOUTIQUE-GENERACION.json` | `git mv` |
| `docs/assets/avatar-neutral-original.png` | `frontend/docs/assets/avatar-neutral-original.png` | `git mv` |
| `docs/history/README-before-separation.md` | `_revisar/docs/history/README-before-separation.md` | `git mv` |
| `audit/` (5 informes) | `_revisar/audit/` | `git mv` |
| `output/` (366 MB generados) | `_revisar/output/` o fuera del repo | mover; ver decisión |
| `third_party/dollmaker/` | `frontend/third_party/dollmaker/` | `git mv` |
| `THIRD_PARTY_NOTICES.md` | `frontend/THIRD_PARTY_NOTICES.md` | `git mv` |
| `scripts/smoke-test.mjs` | `scripts/smoke-test.mjs` | se queda (excepción) |
| `scripts/deployment-audit.test.mjs` | `scripts/deployment-audit.test.mjs` | se queda (excepción) |
| `scripts/preparar-video-boutique.mjs` | `frontend/scripts/preparar-video-boutique.mjs` | `git mv` + rutas |
| `scripts/render-boutique.py` | `frontend/scripts/render-boutique.py` | `git mv` + rutas |
| `scripts/render-boutique-film.py` | `frontend/scripts/render-boutique-film.py` | `git mv` + rutas |
| `scripts/abrir-con-gpu.mjs` | `frontend/scripts/abrir-con-gpu.mjs` | `git mv` |
| `scripts/instalar-autoinicio.mjs` | `backend/scripts/instalar-autoinicio.mjs` | `git mv` + rutas |
| `scripts/by-jers-dev.service` | `backend/scripts/by-jers-dev.service` | `git mv` |
| `scripts/preparar-estatico.mjs` | — | eliminar: solo hacía `npm run build` del frontend |
| `.vercelignore` (raíz) | — | eliminar: cada proyecto tiene el suyo |
| `backend/src/http/static-site.js` | `backend/src/http/static-site.js` | quitar ruta relativa al frontend |
| `backend/tests/env-production.test.js` | igual | corregir resolución de `supertest` |
| `backend/tests/security-privacy.test.js` | igual | corregir resolución de `jsonwebtoken` |
| `frontend/angular.json` (proyecto `angular`) | proyecto `by-jers` | opcional; ver decisión |

## 3. Código compartido

- **No hay código fuente compartido** entre frontend y backend.
- `makeup-rules.json` está duplicado a propósito: el backend valida premios con él y el frontend lo usa en el estudio. Se mantiene la copia y el test de contrato (`scripts/deployment-audit.test.mjs`) que exige que sean idénticos. La alternativa (generar la copia del frontend desde el backend en build) acopla los builds; no la recomiendo.
- El contrato de la API se documenta en `backend/README.md`; el frontend solo habla por `core/services/api.service.ts`.

## 4. Variables de entorno por proyecto

### Backend (`backend/.env.example`, ya existe y se amplía)

| Grupo | Variables |
|---|---|
| Servidor | `NODE_ENV`, `HOST`, `PORT`, `TRUST_PROXY_HOPS` |
| Base de datos | `MONGODB_URI`, `MONGO_MAX_POOL_SIZE`, `MONGO_SERVER_SELECTION_TIMEOUT_MS` |
| Auth | `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_EXPIRES_IN`, `JWT_COOKIE_NAME`, `SESSION_EXPIRES_IN`, `REMEMBER_ME_EXPIRES_IN`, `ADMIN_SESSION_EXPIRES_IN` |
| CORS / origen | `FRONTEND_URL`, `FRONTEND_ALLOWED_ORIGINS`, `API_ORIGIN` |
| Cookies | `COOKIE_SECURE`, `COOKIE_SAME_SITE` |
| Rate limit | `RATE_LIMIT_*`, `AUTH_RATE_LIMIT_*`, `CONTACT_RATE_LIMIT_*`, `REDIS_*`, `RATE_LIMIT_STORE` |
| Seguridad | `CSP_*`, `HEALTH_DETAIL_TOKEN`, `SECRETS_FROM_ENV` |
| Negocio | `WHATSAPP_NUMBER`, `SHIPPING_COST`, `SHIPPING_FREE_FROM`, `TAX_RATE_BP` |
| Correo / Sentry | `EMAIL_*`, `SMTP_*`, `SENTRY_*` |
| Estático opcional | `SERVE_STATIC`, `STATIC_DIR` |
| Seed | `SEED_*` |

### Frontend (`frontend/.env.example`, nuevo)

| Variable | Uso |
|---|---|
| `PUBLIC_API_URL` | Se inyecta en build como `<meta name="api-base-url">`. Ejemplo: `https://api.byjers.com`. |
| `API_BASE_URL` | Opcional en runtime (`window.API_BASE_URL`); si no, se usa el meta o el mismo origen. |

No hay secretos en el frontend.

## 5. Qué queda en `_revisar/`

- `audit/` — 5 informes de auditorías anteriores.
- `docs/history/README-before-separation.md` — README histórico.
- `output/` — renders, frames y evidencias (366 MB, ya ignorado por git).
- `scripts/preparar-estatico.mjs` — redundante; se elimina tras confirmar que nadie lo llama.
- `backend/.env.admin-acceso.json` y `backend/.env.atlas-provisioning.json` — **no se mueven**: son credenciales locales ignoradas por git. Se avisa para rotarlas si se compartieron.
- `frontend/dist/`, `frontend/.angular/`, `node_modules/`, `backend/coverage/` — generados, ignorados; no se versionan.

## 6. Plan de pasos (de menor a mayor riesgo)

Cada paso termina con verificación y commit pequeño.

1. **Mover documentación y assets** (`docs/`, `audit/`, `third_party/`, `output/`) y actualizar referencias. Riesgo: bajo. Verificación: build y tests siguen igual.
2. **Arreglar los 2 tests de backend** que asumen `node_modules` de la raíz. Verificación: 389/389.
3. **Desacoplar `static-site.js`**: `SERVE_STATIC` solo monta si hay `STATIC_DIR` explícito; sin ruta relativa al frontend. Añadir alias `GET /health`. Limpiar `backend/eslint.config.js`. Verificación: backend aislado en carpeta temporal, tests y smoke.
4. **Frontend**: añadir lint (ESLint + Angular ESLint), `.env.example`, `README.md`, `Dockerfile` multi-stage + `.dockerignore`. Verificación: lint, typecheck, tests, build.
5. **Backend**: `README.md`, `Dockerfile` + `.dockerignore`, `.env.example` actualizado. Verificación: build de imagen y arranque con Mongo.
6. **Raíz**: `README.md`, `.gitignore` final, `docker-compose.yml` (mongo + backend + frontend), actualizar CI. Verificación: `docker compose up` y smoke completo.
7. **Auditoría final** con `AUDITORIA.md`: estructura, instalación desde cero, funcionalidad vs BASELINE, Docker, calidad y seguridad.
8. **Opcional y al final**: renombrar el proyecto Angular `angular` → `by-jers` y la salida `dist/angular` → `dist/by-jers`, actualizando `angular.json`, `vercel.json`, scripts y documentación.

## 7. Decisiones que necesito de ti

1. **¿Apruebas la estructura y el plan?** Responde `aprobado` (o dime qué cambio).
2. **`output/` (366 MB)**: ¿lo muevo a `_revisar/output/`, lo saco fuera del repo, o lo dejo donde está?
3. **`scripts/` de aceptación en la raíz**: ¿aceptas la excepción de dos scripts, o los meto dentro de cada proyecto?
4. **Renombrar `angular` → `by-jers`**: ¿lo hago al final (recomendado) o lo dejamos como está para no tocar Vercel?

Mientras no respondas, no se mueve ni se borra nada.
