# AUDIT_LOG — By Jers

Fecha de reanudación: 2026-12-02. Rama actual: `master`. Repositorio sin cambios al iniciar la reanudación. Informe reconstruido con evidencia repetida en esta sesión; no se da por válido lo anterior que no se haya vuelto a comprobar.

## Fase 0 — Reconocimiento y respaldo

- Tag de respaldo existente: `backup-pre-auditoria` → `1c05966`. No se ha reescrito historia, no se han borrado ramas ni datos.
- Stack confirmado: frontend Angular 20 + TypeScript; backend Node 22 ESM + Express 4; MongoDB/Mongoose 8; bcryptjs; JWT en cookie + CSRF; Nodemailer/SMTP + Resend opcional; Firebase Auth para Google; SMS propio OTP sobre TextBelt (cuota gratuita); pagos manuales por WhatsApp (no pasarela); imágenes con Cloudinary opcional; Vercel frontend/backend. Backend Node `22.x`.
- `.gitignore` cubre `.env`, `.env.*`, excepto `.env.example`, `node_modules`, builds (`dist`, `.angular`, `coverage`, `output`) y archivos locales. `git ls-files` no lista `.env` reales; solo plantillas `.env.example`.
- Variables revisadas por `grep` de `process.env.*` / `import.meta.env.*`. `frontend/.env.example`, `backend/.env.example`, `.env.example` son plantillas sin valores reales. Se añadió documentación de `PUBLIC_FIREBASE_CONFIG` en `frontend/.env.example`.
- Dependencias instaladas. Línea base repetida en esta reanudación tras el cambio: frontend `npm audit` 0; backend `npm audit` 0.
- Verificación local antes de publicar: frontend `npm ci --include=dev` limpio OK (con `EBADENGINE`, `install-scripts` y avisos de deprecación, no con engine-strict); `npm audit` 0; `npm run lint` OK; `npm run typecheck` OK; `npm test` 104/104; `npm run build` OK. Backend `npm run lint` OK; `npm test` 31 suites / 397 tests OK. Hay `EBADENGINE` de Firebase pidiendo Node >=24.12.0 en algunas subdependencias, pero el proyecto declara Node 22 y la instalación/compilación/test local con Node 22.23.5 pasa.
- Mapa principal conservado en documentos previos; no se ha reescrito todo el repositorio. Fases relevantes revisadas por búsquedas selectivas. Estado Vercel consultado sin imprimir valores secretos.

## Fase 1 — Auditoría estática

Evidencia repetida: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm audit`, `git ls-files`, `.gitignore`, lectura de `vercel.json`, `nginx.conf` citado por informe anterior, `frontend/scripts/configure-build.mjs`, `backend/src/services/firebaseAdmin.js`, `backend/src/services/smsVerification.js`, `backend/src/config/env.js`.

### Hallazgos

| ID | Severidad | Archivo:línea | Descripción | Evidencia (comando/salida) | Estado |
|---|---|---|---|---|---|
| CSP-LOCAL-01 | crítico | `frontend/nginx.conf:23` | CSP bloqueaba frontend `localhost:8080` → API `localhost:3000`, impidiendo `/api/auth/me` y admin. | Fix anterior `1c05966`; no re-verificado en navegador en esta reanudación. | corregido |
| AUDIT-NPM-01 | alto | `frontend/package-lock.json`; `frontend/package.json` `overrides` | `tar <=8.0.1` vulnerable en tooling Angular (`@angular/cli` → `pacote`). `npm audit fix` sin `--force` no lo resolvía. | `npm audit` frontend: 1 high `tar`; `npm ls tar`: `tar@7.5.24`. Causa raíz: dependencia transitiva bajo rango vulnerable, no código e-commerce. | corregido |
| ENV-FIREBASE-01 | medio | `frontend/.env.example`; `frontend/scripts/configure-build.mjs` | Faltaba documentar `PUBLIC_FIREBASE_CONFIG` en plantilla frontend, aunque la build lo requiere para Google/Firebase. | `grep PUBLIC_FIREBASE_CONFIG`; `vercel env ls production` no lista `PUBLIC_FIREBASE_CONFIG`. | corregido documentalmente; **BLOQUEADO** en producción sin valores Firebase |
| FIREBASE-NODE-01 | bajo | `frontend/package.json`; lockfile | Firebase puede emitir `EBADENGINE` requiriendo Node >=24.12.0 mientras backend/proyecto fija Node 22; build local pasa. | salida `npm install` / `npm ci --include=dev`; `npm run build` OK; `node -v` v22.23.5. | pendiente verificar versión Node real de Vercel; `npm ci` local pasa sin engine-strict; no se cambia stack |
| SMS-PROVIDER-01 | alto | `backend/src/services/smsVerification.js:29` | SMS usa TextBelt `key: 'textbelt'`, cuota gratuita global, no es proveedor production-grade; frontend SMS no usa Firebase Phone sino endpoints propios `/auth/sms/*`. | lectura de `smsVerification.js`; `grep` frontend `solicitarSms/confirmarSms`. | **BLOQUEADO** sin probar SMS real al número de prueba del usuario; no se inventa proveedor ni se piden secretos por chat |
| FIREBASE-PROD-01 | alto | `backend/src/services/firebaseAdmin.js`; `frontend/src/app/core/services/firebase-auth.service.ts` | Google/Firebase requiere `PUBLIC_FIREBASE_CONFIG` frontend y `FIREBASE_SERVICE_ACCOUNT` (o triple `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) backend; proyecto Firebase con Google activo y dominio autorizado. | `vercel env ls production` no lista esas variables. | **BLOQUEADO** sin credenciales; no se prueba login Google real |
| ADMIN-E2E-01 | alto | panel `/admin`; backend auth/admin | Falta verificación E2E con admin real sin imprimir credenciales. | `git`/docs no acreditan; no se ha ejecutado login admin real en esta reanudación. | **BLOQUEADO** sin sesión/seed seguro; backend 397 tests y 401 sin sesión ya pasan |

No se han encontrado secretos nuevos que imprimir ni commitear. La vulnerabilidad `tar` afecta dependencias de build, no el código de negocio. No se ha repetido escaneo gitleaks en esta reanudación; el informe previo no se da por suficiente sin repetirlo antes de publicar.

## Fase 3 — Corrección

- Cambio mínimo: añadir `overrides.tar = "^8.0.5"` en `frontend/package.json` y actualizar `frontend/package-lock.json`. No se cambia stack ni se añade dependencia directa. `npm install` instala `tar@8.0.5`.
- Cambio documental: añadir `PUBLIC_FIREBASE_CONFIG` opcional a `frontend/.env.example`.
- `npm audit fix` se probó sin `--force`; no resolvió `tar`. No se ejecuta `npm audit fix --force`.
- Tras cada corrección se repiten pruebas relevantes; tras `tar`, frontend `npm audit` 0, `lint`, `typecheck`, `test` 104/104, `build` OK. Backend sin cambios de código; `npm audit` 0, `lint`, `test` 397/397.
- `git diff --check` OK; commit de corrección `939fd53`; push sin force a `audit/final-fixes-resume`. `git push origin master` a `origin/master` fue rechazado por non-fast-forward; merge normal abortado por conflictos extensos; no se usó force.

## Fase 4 — Preparación para Vercel

- `vercel whoami` autenticado (`charmin990530-sudo`); no se muestra token.
- Frontend Vercel `byjers`, backend `byjers-api`. `vercel env ls production` revisado sin imprimir valores. Frontend producción no muestra `PUBLIC_FIREBASE_CONFIG`; backend no muestra `FIREBASE_*`; `PUBLIC_API_URL` presente pero producción usa same-origin `/api` + proxy `frontend/vercel.json`.
- `frontend/vercel.json`: `npm run build`, output `dist/angular/browser`, `npm ci --include=dev`, SPA rewrites, `/api/:path*` proxy a `https://byjers-api.vercel.app/api/:path*`, headers CSP/seguridad, `installCommand`. `backend/vercel.json`: `api/index.js`, rewrite `/api/:path*`. Build local produce `frontend/dist/angular/browser/index.html`.
- `frontend/scripts/configure-build.mjs`: en producción no inyecta meta `api-base-url`; `PUBLIC_FIREBASE_CONFIG` inyecta `firebase-config` si existe. No se ha impreso configuración real.
- `PUBLIC_FIREBASE_CONFIG`, `FIREBASE_SERVICE_ACCOUNT` / triple Firebase, SMTP real, `EMAIL_*`, MongoDB Atlas accesible desde internet, `JWT_SECRET`, `FRONTEND_*`, `API_ORIGIN`, `COOKIE_SECURE`, `RATE_LIMIT_STORE`, Redis si aplica, `SECRETS_FROM_ENV`, `TRUST_PROXY_HOPS`, `SENTRY_*` son valores externos; no se pueden verificar valores secretos desde repo. No se ha confirmado base internet, cookies en producción, spam, correo real, SMS real ni pago sandbox.
- No se han subido variables desde `.env` ni se han registrado valores secretos. `vercel env ls` se usa solo para revisar nombres/presencia y no equivale a verificar conexión.

## Fase 5 — Entrega y despliegue

- `git diff --check` OK. `vercel deploy --prod` ejecutado desde raíz del repo (ejecutarlo dentro de `frontend/` falla por Root Directory `frontend`). Deploy `dpl_GTLCX3Gy8RnGV1p1kgw9CqxquhXg`, `READY`, target `production`, URL `https://byjers-5b1e8pq00-juanda5.vercel.app`, alias `https://byjers-juanda5.vercel.app`. `vercel inspect` OK. Backend no cambió y no se redeployó.
- Smoke producción sin datos ni envíos: `/` 200; `/tienda` 200; `/api/health` 200; `/api/products` 200; `/api/admin/dashboard` sin sesión 401; `/api/auth/csrf` emite `jers_csrf` (`Secure`, `SameSite=None`, `Path=/`, no `Domain`; valor no registrado).
- Push sin force: `origin/audit/final-fixes-resume`; `origin/master` no se pudo actualizar por divergencia. Deploy se hizo desde la copia local, no se afirma que `origin/master` contenga el commit. No se verifica correo/SMS/admin real/pago sandbox.
- Scan de secretos no repetido con gitleaks (no instalado); `git ls-files`, `.gitignore`, `git diff --check` y revisión de diff no encuentran secretos nuevos.

## Fase 6 — Informe final

- `AUDIT_REPORT.md` previo no debe leerse como estado final; contiene hallazgos pendientes y cifras antiguas. Debe actualizarse tras verificación. Este `AUDIT_LOG.md` es el registro reproducible de la reanudación.
- Criterio de terminado **no cumplido todavía**: `AUDIT-NPM-01` corregido, deploy `READY` y smoke básico OK; restan verificaciones bloqueadas (`Firebase`, SMS real, correo real, admin E2E, pago sandbox, `origin/master`, scan gitleaks) y auditoría final.

## Reanudación 2026-12-02 — cierre funcional

- Punto de partida verificado: `877ce1a`, trabajo limpio, rama nueva `audit/completion-2026-12-02`; `origin/master` conserva una estructura antigua, divergente. No se fuerza ni se elimina historia.
- Producción confirmada por API Vercel: frontend y backend READY; `/api/health` responde JSON 200 a través de la web y directamente. Dependencias: npm audit frontend/backend 0. Lint y tipos pasan; suite completa verificada.
- Correo: Gmail abierto contiene un mensaje real «Confirma tu correo en By Jers» de esta madrugada. Esto confirma la recepción anterior, no una nueva prueba ni la llegada a terceros. Conector Gmail y contraseña de aplicación guardada no autentican; se conserva la sesión del navegador.
- FIREBASE-PROD-01: bloqueo confirmado en Firebase Console: la cuenta necesita activar verificación en dos pasos antes de entrar. No se intenta eludir ese requisito; configuración y prueba Google quedan pendientes de ese paso del titular.
- ADMIN-UI-02 (medio): el backend permite listar usuarios, pero el panel no ofrece esa vista. Se completará la consulta con búsqueda y paginación.
- ADMIN-UI-03 (medio): solo se pueden editar precio, stock y visibilidad; faltan nombre, descripción, categoría, marca e imagen en el editor existente.
- DASHBOARD-02 (medio): caché local de 45 s no observa altas de usuarios/productos ni mutaciones en otra instancia Vercel. Se reproduce con una prueba sobre MongoDB temporal antes del arreglo.
- Las pruebas funcionales usarán MongoDB desechable con correo desactivado. No se modifica inventario ni cuentas reales.

### Cierre funcional verificado antes de publicar

- Registro/verificación: backend `verification-email.test.js` y `auth.test.js` pasan; en la suite total no se envía correo real. La verificación genera token firmado de 24 h a la dirección registrada, botón `Confirmar mi correo`, reenvío seguro con límite de un minuto, confirmación idempotente y correo de bienvenida best-effort. SMTP real en producción sigue sin una nueva prueba de bandeja en esta sesión.
- Admin: vista **Usuarios** añadida con búsqueda nombre/correo, estado, correo confirmado, celular, perfil y paginación; backend ya devolvía lista paginada y ahora expone `telefono`/`emailVerificado`. Ficha completa editable: nombre, descripción, descripción corta, categoría, marca, precio, precio anterior, stock, imagen principal conservando secundarias/posición, destacado, promoción y visibilidad; no convierte vacíos en 0. Cancelación de edición permite reabrir la misma ficha.
- Dashboard: eliminada caché por proceso de 45 s y sus invalidaciones; cada lectura consulta MongoDB, apto para varias instancias. `DASHBOARD-02` corregido con prueba `dashboard-freshness.test.js`.
- Auditoría funcional contra app construida + MongoDB temporal + correo desactivado: **122/122** comprobaciones, **0 excepciones JavaScript**, incluyendo registro, login, admin, usuarios, alta/edición/ocultación, carrito, checkout manual, pedidos y dashboard.
- Backend: lint OK, **32/32 suites**, **398/398 tests**, `npm audit` **0**. Frontend: lint OK, typecheck OK, **107/107**, build OK, `npm audit` **0**. `git diff --check` OK. `gitleaks` no está instalado; no se afirma scan con esa herramienta.
- No verificado en esta sesión: correo real a bandeja externa, SMS real, login Google/Firebase real, producción MongoDB externa, pago sandbox, `origin/master`. Firebase sigue bloqueado por activación de verificación en dos pasos en la cuenta del titular.
