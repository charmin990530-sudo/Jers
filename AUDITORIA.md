# AUDITORÍA FINAL — separación frontend / backend

- **Proyecto:** By Jers
- **Rama:** `refactor/separacion-front-back`
- **Código auditado:** `faa1aea` (este informe se agrega en un commit posterior solo de documentación)
- **Tag del estado original:** `antes-del-refactor`
- **Fecha:** 30 de noviembre de 2026
- **Alcance:** estructura, independencia, funcionalidad, Docker, seguridad y calidad.
- **Fuera de alcance:** despliegue real a producción, compras reales y correo real.

## Veredicto

La separación cumple el objetivo: `frontend/` y `backend/` son proyectos
independientes, cada uno instala, compila, prueba y arranca por separado. La
funcionalidad medida iguala o supera la línea base. No se desplegó nada.

Quedan observaciones que no bloquean la separación: el proyecto Angular conserva
el nombre interno `angular`, el número de WhatsApp sigue escrito en tres archivos
del frontend y el `docker-compose.yml` es de desarrollo (Mongo sin autenticación).

---

## 1. Estructura final

```
by-jers/
├── frontend/                 Angular 20 independiente
│   ├── src/ public/ docs/ scripts/ third_party/
│   ├── Dockerfile  nginx.conf  .dockerignore
│   ├── .env.example  .gitignore  README.md
│   ├── angular.json  package.json  package-lock.json
│   └── vercel.json
├── backend/                  Express 4 + MongoDB independiente
│   ├── api/ src/ tests/ scripts/ thunder-tests/
│   ├── Dockerfile  .dockerignore
│   ├── .env.example  .gitignore  README.md
│   ├── package.json  package-lock.json
│   └── vercel.json
├── scripts/                  solo aceptación
│   ├── smoke-test.mjs
│   └── deployment-audit.test.mjs
├── _revisar/                 cuarentena (8 archivos, 108 KB)
├── .github/workflows/ci.yml
├── .gitignore  .gitleaks.toml  .env.example
├── docker-compose.yml
├── README.md
├── DIAGNOSTICO.md  BASELINE.md  PROPUESTA.md  AUDITORIA.md
```

Comprobaciones:

- No hay `package.json`, `package-lock.json` ni `node_modules` en la raíz.
- Cada proyecto tiene sus siete archivos obligatorios:

| Archivo | Frontend | Backend |
|---|---|---|
| `package.json` | sí | sí |
| `package-lock.json` | sí | sí |
| `.env.example` | sí | sí |
| `.gitignore` | sí | sí |
| `Dockerfile` | sí | sí |
| `.dockerignore` | sí | sí |
| `README.md` | sí | sí |

Excepciones conscientes y justificadas:

- `scripts/` contiene las dos pruebas de aceptación que comparan ambos
  proyectos; el documento de trabajo pedía un smoke test único.
- `.github/`, `.gitignore`, `.gitleaks.toml` y `.env.example` son infraestructura
  del repositorio, no proyectos.
- `_revisar/` es la zona de cuarentena solicitada: 5 informes de auditorías
  anteriores, el README histórico, `preparar-estatico.mjs` (redundante) y el
  `.vercelignore` de la etapa monorepo.
- `output/` (366 MB de renders y evidencias) se movió fuera del repositorio a
  `../by-jers-output`; no se versiona.

---

## 2. Independencia real

Método: `git archive HEAD frontend` y `git archive HEAD backend` a carpetas
vacías en `/tmp/opencode/`, sin `node_modules`, `dist` ni `.angular`. Es lo más
parecido a clonar cada proyecto en un repositorio nuevo.

| Verificación | Frontend | Backend |
|---|---|---|
| Archivos extraídos desde git | 176 | 104 |
| `npm ci` limpio | OK | OK |
| `npm run lint` | OK, 0 errores | OK, 0 errores |
| `npm run typecheck` | OK | no aplica (JS) |
| Pruebas | 100/100 | 390/390 |
| Build | OK, 20 MB | no requiere build |
| Arranque aislado | `ng serve` en 4301 → 200 y `<app-root>` | `node src/app.js` en 3101 → `/health` 200, `/api/products` 200 |

Pruebas de desacoplamiento:

- El backend arrancó desde la copia limpia **sin el frontend presente**:
  `/health` y `/api/products` respondieron 200; `/` respondió 404 porque
  `SERVE_STATIC=false`. Ya no adivina la ruta del build Angular.
- `backend/src/http/static-site.js` solo monta el sitio si `SERVE_STATIC=true` y
  `STATIC_DIR` contiene un `index.html`. Probado en ambos sentidos:
  - sin `STATIC_DIR`: aviso y `/` 404;
  - con `STATIC_DIR=../frontend/dist/angular/browser`: `/` y `/tienda` 200.
- `grep` sobre `backend/src`, `backend/tests`, `backend/scripts` no encontró
  imports ni rutas al frontend; solo comentarios y variables `FRONTEND_URL`.
- `grep` sobre `frontend/src`, `frontend/scripts` no encontró imports al backend;
  solo un comentario sobre el comportamiento de la API.
- Los dos tests que fallaban por buscar `node_modules` en la raíz ahora usan el
  `node_modules` de `backend/`. Pasan en la copia aislada.
- `scripts/deployment-audit.test.mjs`: 3/3. Verifica que cada servicio tenga
  manifiesto y lock propios y que las reglas de maquillaje duplicadas coincidan.

---

## 3. Funcionalidad frente a la línea base

| Medición | BASELINE | AUDITORÍA |
|---|---|---|
| Pruebas backend | 387/389 (2 fallos preexistentes) | **390/390** |
| Pruebas frontend | 100/100 | **100/100** |
| Lint backend | OK | OK |
| Lint frontend | no existía | **OK** |
| Typecheck frontend | OK | OK |
| Build frontend | OK, 20 MB | OK, 20 MB |
| Smoke test | 24/24 | **24/24** |
| Smoke con login de cliente | no ejecutado | **28/28** |
| Rutas de frontend en navegador | 11 rutas, 0 errores | 0 errores de consola, 12 tarjetas de producto |

El smoke test contra la pila Docker cubrió: salud con base conectada, catálogo,
destacados, promociones, categorías, marcas, búsqueda, categoría por slug,
detalle de producto, productos del estudio, emisión de CSRF, 401 de carrito y
pedidos sin sesión, 404 JSON controlado y diez rutas del frontend. Con las
credenciales de la semilla de demostración también verificó login, `/auth/me`,
carrito autenticado y logout.

En navegador (Firefox, `http://localhost:8080/tienda`) se confirmó:

- 12 tarjetas de producto renderizadas;
- llamadas a `http://localhost:3000/api/products/featured`,
  `/promociones`, `/marcas` y `/auth/me` con respuestas 200/401 esperadas;
- 0 errores de consola.

Nota: si se abre el frontend por `127.0.0.1:8080` mientras la API se compiló como
`http://localhost:3000`, el navegador considera distintos sitios y rechaza la
cookie CSRF por `SameSite=Lax`. Es una consecuencia de mezclar nombres de host,
no un fallo de la separación. El README y Compose usan `localhost:8080` para que
todo sea el mismo sitio.

---

## 4. Docker y despliegue

| Elemento | Resultado |
|---|---|
| Imagen frontend | `by-jers-frontend:test`, 114 MB, Nginx 1.27 Alpine |
| Imagen backend | `by-jers-backend:test`, 400 MB, Node 22 Alpine, usuario `node` |
| `docker compose up --build` | OK: Mongo, backend y frontend |
| Healthchecks | los tres servicios `healthy` |
| Smoke contra Compose | 24/24 y 28/28 |
| Cabeceras Nginx | CSP, `X-Frame-Options: DENY`, `Permissions-Policy`, `Cache-Control` por tipo |
| Fallback SPA | `/`, `/tienda`, `/estudio` → 200 HTML |
| Backend aislado con Mongo local | `/health` 200, `/api/products` 200, `/` 404 |
| Vista estática opcional | con `STATIC_DIR` → `/` y `/tienda` 200 |

La imagen del frontend se probó con `PUBLIC_API_URL=https://api.example.com` y la
meta etiqueta se inyectó correctamente. La del backend se probó con una
`MONGODB_URI` real local y respondió con la base conectada.

**No se desplegó a Vercel ni a producción.** Los `vercel.json` se conservan sin
cambios funcionales; el frontend sigue publicando en `dist/angular/browser`.

---

## 5. Seguridad

- **Gitleaks sobre todo el historial:** 144 commits escaneados, 4.77 MB,
  **0 fugas**. Se ejecutó con el `.gitleaks.toml` del repositorio.
- **Archivos versionados con nombre sensible:** solo `.env.example` en raíz,
  `backend/.env.example` y `frontend/.env.example`. Ningún `.env` real.
- **Secretos reales:** viven en `backend/.env`,
  `backend/.env.admin-acceso.json` y `backend/.env.atlas-provisioning.json`,
  todos ignorados por git. **Si alguno se compartió fuera de su equipo, debe
  rotarse.**
- **Frontend:** no contiene secretos; todo lo compilado es público.
- **Backend:** valida el entorno al arrancar; en producción exige JWT fuerte,
  HTTPS, cookies seguras y orígenes válidos. Las pruebas de seguridad cubren
  CSRF, rate limiting, cabeceras, validación y privacidad.
- **Compose:** Mongo no publica puerto al host y no tiene autenticación. Es
  aceptable para desarrollo local, **no para producción**.
- **Cabeceras:** verificadas con `curl` en la imagen Nginx; coinciden con
  `vercel.json` (CSP, `nosniff`, `DENY`, `no-referrer`, permisos vacíos).

---

## 6. Calidad y observaciones

Fortalezas:

- Separación limpia de dependencias, scripts, entornos, Docker y documentación.
- 490 pruebas automatizadas en verde entre ambos proyectos (390 + 100).
- Smoke test repetible como criterio de aceptación.
- CI actualizado para correr lint de ambos proyectos, typecheck, pruebas en dos
  zonas horarias, auditoría de dependencias y build.
- Sin secretos en el historial.

Observaciones no bloqueantes:

1. **Nombre interno Angular:** el proyecto sigue llamándose `angular` y publica
   en `dist/angular/browser`. No afecta la independencia. Renombrarlo a
   `by-jers` obliga a tocar `angular.json`, `vercel.json`, Dockerfile, Nginx y
   documentación; se dejó para una decisión aparte para no arriesgar el
   despliegue actual de Vercel.
2. **WhatsApp en el frontend:** `573114333561` sigue escrito en `app.ts`,
   `home.html` y `contacto.html`. Es un dato de contacto público, no un secreto;
   hacerlo configurable requeriría un endpoint o una variable de build.
3. **`docker-compose.yml` de desarrollo:** Mongo sin usuario ni contraseña y
   `COOKIE_SECURE=false`. No usar tal cual en producción.
4. **Scripts de auditoría del backend:** `backend/scripts/audit-browser.mjs`
   escribe en `output/playwright`; es una herramienta local, no una dependencia
   del arranque.
5. **npm bloquea scripts de instalación:** en esta máquina npm 12 advierte sobre
   `mongodb-memory-server`, `esbuild`, `lmdb`, `msgpackr-extract` y
   `@parcel/watcher`. Las instalaciones y pruebas funcionaron desde caché. En un
   clon limpio puede hacer falta `npm install-scripts approve`.
6. **Aviso de Karma:** `404: /base/media/manrope-latin-wght-normal.woff2` en las
   pruebas del frontend. Ya existía en la línea base, no rompe ninguna prueba y
   no afecta al build.
7. **Mongo en Docker:** avisos de XFS y de acceso sin control de usuarios. Son
   esperables en un contenedor de desarrollo.
8. **Errores controlados en logs del backend:** los 401/404 del smoke test se
   registran como “Error controlado”; son parte del comportamiento esperado.

---

## 7. Qué no se pudo verificar

- Despliegue real en Vercel (frontend y backend) con dominios y variables de
  producción.
- MongoDB Atlas, Redis, SMTP y Sentry reales.
- Flujos completos de administrador más allá de la semilla y el login de
  cliente (crear/editar productos, pedidos, usuarios) en esta auditoría.
- Pagos reales: la aplicación no integra pasarela; el pedido termina en
  WhatsApp.
- Correo real de recuperación de contraseña y contacto.
- Prueba en un teléfono físico y en Safari/iOS.
- Rotación de credenciales: no se puede verificar desde el repositorio si alguna
  se compartió; queda como advertencia.

---

## 8. Checklist de aceptación

| Requisito | Estado |
|---|---|
| Raíz sin proyectos sueltos ni `node_modules` | Cumple |
| `frontend/` y `backend/` independientes | Cumple, probado en copias limpias |
| Dependencias, scripts, env, gitignore, Docker y README propios | Cumple |
| Sin cambios de lógica, rutas, contratos ni esquema | Cumple; solo se agregó `/health` como alias |
| Sin borrar sin confirmar; dudas en `_revisar/` | Cumple |
| Sin secretos versionados | Cumple; gitleaks 0 fugas |
| Verificación tras cada paso | Cumple; 9 commits con pruebas/build |
| Smoke test como criterio de aceptación | Cumple; 24/24 y 28/28 |
| Documentación de diagnóstico, línea base y auditoría | Cumple |
| Sin despliegue automático a producción | Cumple |

---

## 9. Recomendaciones siguientes (fuera de este refactor)

1. Rotar cualquier credencial que haya salido del equipo.
2. Decidir si se renombra el proyecto Angular `angular` → `by-jers`.
3. Mover el número de WhatsApp a configuración si va a cambiar por campaña.
4. Endurecer Compose con usuario/contraseña de Mongo si se usa fuera de local.
5. Añadir el smoke test a CI con MongoDB de servicio y servidores levantados.
6. Corregir el 404 de la fuente Manrope en Karma.
7. Tipar gradualmente los `any` del frontend (hoy desactivados en ESLint para no
   mezclar un refactor de tipos con la separación).

---

## 10. Evidencia reproducible

```bash
# Copias limpias desde git
git archive HEAD frontend | tar -x -C /tmp/audit-frontend --strip-components=1
git archive HEAD backend  | tar -x -C /tmp/audit-backend  --strip-components=1

# Frontend
cd /tmp/audit-frontend && npm ci && npm run lint && npm run typecheck && npm test && npm run build

# Backend
cd /tmp/audit-backend && npm ci && npm run lint
NODE_ENV=test JWT_SECRET=... npm test

# Contrato de despliegue
node --test scripts/deployment-audit.test.mjs

# Pila completa
cp .env.example .env   # define JWT_SECRET
docker compose up --build -d
API_URL=http://127.0.0.1:3000 FRONTEND_URL=http://127.0.0.1:8080 node scripts/smoke-test.mjs

# Secretos
docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:latest \
  detect --source=/repo --config=/repo/.gitleaks.toml --redact
```

Resultados de esta ejecución: frontend 100/100, backend 390/390, contrato 3/3,
smoke 24/24 (28/28 con login), gitleaks 0 fugas, Compose con tres servicios
`healthy`.

## Actualización posterior a la auditoría

- Se añadió el número de WhatsApp `311 433 35 61` (enlace `wa.me/573114333561`)
  y el correo `charmin990530@gmail.com` en el pie y en la página de contacto.
- Se corrigió la idempotencia bajo concurrencia de pedidos: la segunda petición
  ahora espera a que aparezca el pedido creado por la primera y devuelve `200`.
- Verificación repetida tras los cambios: backend 390/390, frontend 100/100,
  lint y typecheck en verde, smoke 24/24, Playwright sin errores de consola.
- Gitleaks sigue sin fugas.