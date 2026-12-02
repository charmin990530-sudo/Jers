# AUDIT_REPORT — By Jers (e-commerce bootcamp final)

Fecha: 2026-12-02
Auditoría guiada por brief. Rama de trabajo: `master`; push sin force a `audit/final-fixes-resume`. `origin/master` no se pudo actualizar por divergencia; no se usó force.

## Estado general

La auditoría está en curso. Fase 0–4 completadas parcialmente; `AUDIT-NPM-01` corregido. Fase 5 en curso. No se declara terminado hasta verificar deploy y smoke producción. Ver `AUDIT_LOG.md` para evidencia detallada y bloqueos reales.

## Tabla de hallazgos

| ID | Severidad | Descripción | Archivo:Línea | Estado | Commit |
|---|---|---|---|---|---|
| CSP-LOCAL-01 | Crítico (local) | Frontend en `localhost:8080` llamaba a API en `localhost:3000`, pero CSP (`connect-src 'self' https:`) lo bloqueaba → `/api/auth/me` no llegaba a la API → panel admin inaccesible y no se podía crear producto. | `frontend/nginx.conf:23` | **RESUELTO** (fix aplicado, build, redeploy, verificación en navegador) | `1c05966` |

Hallazgos adicionales:

| ID | Severidad | Descripción | Archivo:Línea | Estado |
|---|---|---|---|---|
| AUDIT-NPM-01 | Alto | `npm audit` frontend: 1 high en `tar` (<=8.0.1). `npm audit fix` sin `--force` no lo resolvía. | `frontend/package.json`, `frontend/package-lock.json` | **RESUELTO** con `overrides.tar="^8.0.5"`; `npm audit` 0; `npm ci --include=dev`, lint, typecheck, 104/104 tests y build OK | `939fd53` |

## Resultado de cada flujo

| Flujo | Resultado | Evidencia |
|---|---|---|
| Salud API | OK | `GET /api/health` → 200 `{"success":true,...,"database":"connected"}` |
| Catálogo público | OK | products/featured/promociones/categoria/buscar/:id → 200/404 correcto |
| CSRF | OK | `GET /api/auth/csrf` → 200 con token |
| Admin sin sesión | OK (denegado correcto) | `GET /api/admin/dashboard`, `/api/admin/productos`, `GET /api/orders` → 401 UNAUTHENTICATED |
| Admin con sesión / CRUD | OK (backend) | 397 tests backend OK (incluye POST/PATCH `/api/admin/productos`) |
| Login admin E2E | BLOQUEADO | Falta credencial real del seed (SEED_ADMIN_EMAIL/PASSWORD) para prueba de navegador/API |
| Registro / verificación / SMS / carrito / checkout / dashboard / panel / deploy | En curso | Según avance de fases |

## Lo que debe comprobar el usuario manualmente

- Login real de admin y creación real de producto desde `/admin` → tras fix CSP, el flujo quedó desbloqueado técnicamente; falta credencial y verificación E2E final.
- Llegada real del correo de verificación / bienvenida y SMS (proveedores).
- Pago en modo prueba / flujos de checkout con carrito.
- Acceso visual al panel en móvil/balanced.

## Cómo crear el admin y datos de prueba

- `backend/.env.example` (plantilla completa), `backend/.env` (valores reales locales).
- Seed: `backend/src/seeds/seed.js` con `SEED_CONFIRM_RESET`, `SEED_ADMIN_EMAIL`, `SEED_USER_EMAIL`, `SEED_*_PASSWORD`.
- Admin: `backend/scripts/crear-admin.mjs` → `npm run admin:create`.

## Riesgos conocidos / pendientes / secretos

- Riesgo: CSP local corregido (F1) — pendiente re-verificar en navegador tras redeploy final.
- Corregido: fix npm audit frontend (high, `tar`) con `tar@8.0.5`; `npm audit` 0.
- Pendiente: login E2E admin con credenciales reales.
- Bloqueado: producción Firebase sin `PUBLIC_FIREBASE_CONFIG` ni `FIREBASE_SERVICE_ACCOUNT` / triple Firebase; no se prueba login Google real.
- Bloqueado: SMS real sin probar al número de prueba; proveedor actual TextBelt gratuito, no production-grade.
- Bloqueado: correo real y conexión MongoDB/proveedores externos no verificados en esta reanudación.
- Secretos: no se imprimieron ni commitearon. `.env` real no versionado. Verificar en historial si algún secreto quedó commiteado (regla del brief).

## URL final de producción y hash del último commit

- Frontend: https://byjers-juanda5.vercel.app
- Backend: https://byjers-api.vercel.app
- Último commit del fix auditado: `939fd53` (`fix: actualiza tar...`). Push sin force a `origin/audit/final-fixes-resume`; `origin/master` no actualizado por divergencia. Deploy `READY`: `https://byjers-5b1e8pq00-juanda5.vercel.app`; alias `https://byjers-juanda5.vercel.app`. Smoke: `/` 200, `/tienda` 200, `/api/health` 200, `/api/products` 200, admin sin sesión 401, `/api/auth/csrf` OK.

## Fases restantes

- Fase 3: no quedan hallazgos críticos/altos de dependencias en esta reanudación; revisar bloqueos funcionales restantes.
- Fase 4: completar checklist Vercel (Firebase, correo real, MongoDB internet, SMS real, cookies secure prod; no imprimir secretos).
- Fase 5: `origin/audit/final-fixes-resume` pusheado sin force; deploy `READY`; smoke producción básico OK. `origin/master` no actualizado por divergencia. Correo/SMS/admin/pago sandbox siguen sin verificar.
- Fase 6: reporte final (este documento + `AUDIT_LOG.md`) — en progreso.
