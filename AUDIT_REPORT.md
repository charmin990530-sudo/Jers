# AUDIT_REPORT — By Jers (e-commerce bootcamp final)

Fecha: 2026-12-02
Auditoría guiada por brief. Rama de trabajo: `audit/cleanup` → `audit/final-fixes`.

## Estado general

La auditoría está en curso. Fase 0 a 4 en progreso/completada parcialmente; Fase 5 en curso (merge ok, push de `master` rechazado por divergencia con el remoto).

## Tabla de hallazgos

| ID | Severidad | Descripción | Archivo:Línea | Estado | Commit |
|---|---|---|---|---|---|
| CSP-LOCAL-01 | Crítico (local) | Frontend en `localhost:8080` llamaba a API en `localhost:3000`, pero CSP (`connect-src 'self' https:`) lo bloqueaba → `/api/auth/me` no llegaba a la API → panel admin inaccesible y no se podía crear producto. | `frontend/nginx.conf:23` | **RESUELTO** (fix aplicado, build, redeploy, verificación en navegador) | `1c05966` |

Hallazgos adicionales:

| ID | Severidad | Descripción | Archivo:Línea | Estado |
|---|---|---|---|---|
| AUDIT-NPM-01 | Alto | `npm audit` frontend: 1 high en `tar` (<=8.0.1). Fix automático (`npm audit fix`) no lo resolvió. | lockfile frontend | Pendiente |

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
- Pendiente: fix npm audit frontend (high, `tar`).
- Pendiente: login E2E admin con credenciales reales.
- Secretos: no se imprimieron ni commitearon. `.env` real no versionado. Verificar en historial si algún secreto quedó commiteado (regla del brief).

## URL final de producción y hash del último commit

- Frontend: https://byjers-juanda5.vercel.app
- Backend: https://byjers-api.vercel.app
- Último commit del fix auditado: `1c05966` (fix CSP nginx) sobre `audit/final-fixes` (merge a `master` intentado; push rechazado por divergencia remota — no force push).

## Fases restantes

- Fase 3: fix npm audit frontend (high).
- Fase 4: completar checklist Vercel (env vars, DB internet, cookies secure prod).
- Fase 5: deploy Vercel producción (merge/push bloqueado por divergencia → requiere decisión).
- Fase 6: reporte final (este documento) — en progreso.
