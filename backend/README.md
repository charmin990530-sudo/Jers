# By Jers — Backend (Express + MongoDB)

API REST de la tienda By Jers: catálogo, carrito, pedidos, cuentas,
administración, contacto y el estudio de maquillaje. Es un proyecto Node.js
independiente; el frontend Angular se despliega por separado.

## Requisitos

- Node.js 22 y npm 10+.
- MongoDB 7+ local o una URI de MongoDB Atlas.
- Opcional: Redis para rate limiting compartido en producción.

## Instalación

```bash
npm ci
cp .env.example .env
```

Edita `.env` con tus valores. `JWT_SECRET` es obligatorio y debe tener al menos
64 caracteres aleatorios:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

## Desarrollo

```bash
npm run dev        # node --watch src/app.js
npm start          # node src/app.js
```

Por defecto escucha en `http://127.0.0.1:3000`. La API responde aunque MongoDB
no esté disponible: las rutas que necesitan base devuelven `503
DATABASE_UNAVAILABLE` y se reintenta en cada petición.

Semilla de demostración (solo bases de prueba, nunca producción):

```bash
SEED_CONFIRM_RESET=BORRAR_DATOS_DE_PRUEBA \
SEED_ADMIN_EMAIL=admin@example.com SEED_ADMIN_PASSWORD='...' \
SEED_USER_EMAIL=cliente@example.com SEED_USER_PASSWORD='...' \
npm run seed
```

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor con recarga automática. |
| `npm start` | Servidor de producción. |
| `npm test` | Jest + Supertest + MongoDB en memoria (390 pruebas). |
| `npm run lint` | ESLint sobre todo el proyecto. |
| `npm run check` | Lint y pruebas. |
| `npm run seed` | Semilla de demostración con confirmación explícita. |
| `npm run admin:create` | Crea o promueve un administrador. |

La primera ejecución de `npm test` descarga el binario de MongoDB para
`mongodb-memory-server`; requiere red. Si npm bloquea scripts de instalación:

```bash
npm install-scripts approve
```

## Variables de entorno

Todas están documentadas en `.env.example`. Resumen:

| Grupo | Variables |
|---|---|
| Servidor | `NODE_ENV`, `HOST`, `PORT`, `TRUST_PROXY_HOPS`, `SECRETS_FROM_ENV` |
| Base de datos | `MONGODB_URI`, `MONGO_MAX_POOL_SIZE`, `MONGO_SERVER_SELECTION_TIMEOUT_MS` |
| Autenticación | `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_EXPIRES_IN`, `JWT_COOKIE_NAME`, `SESSION_EXPIRES_IN`, `REMEMBER_ME_EXPIRES_IN`, `ADMIN_SESSION_EXPIRES_IN` |
| CORS / origen | `FRONTEND_URL`, `FRONTEND_ALLOWED_ORIGINS`, `API_ORIGIN` |
| Cookies | `COOKIE_SECURE`, `COOKIE_SAME_SITE` |
| Rate limiting | `RATE_LIMIT_*`, `AUTH_RATE_LIMIT_*`, `CONTACT_RATE_LIMIT_*`, `REDIS_*`, `RATE_LIMIT_STORE` |
| Seguridad | `CSP_*`, `HEALTH_DETAIL_TOKEN` |
| Negocio | `WHATSAPP_NUMBER`, `SHIPPING_COST`, `SHIPPING_FREE_FROM`, `TAX_RATE_BP` |
| Correo | `EMAIL_ENABLED`, `SMTP_*`, `EMAIL_FROM` |
| Observabilidad | `SENTRY_DSN` |
| Vista estática opcional | `SERVE_STATIC`, `STATIC_DIR` |

En producción el proceso se niega a arrancar si falta una variable crítica
(`JWT_SECRET`, `MONGODB_URI`, orígenes HTTPS, cookies seguras…). Revisa el
checklist del final de `.env.example`.

## API

Prefijo `/api`. Todas las respuestas son JSON salvo los estáticos opcionales.

| Recurso | Rutas principales |
|---|---|
| Salud | `GET /health`, `GET /api/health` |
| Autenticación | `POST /api/auth/register`, `/login`, `/logout`, `/forgot-password`, `/reset-password`; `GET /csrf`, `/me`; perfil y direcciones |
| Productos | `GET /api/products`, `/featured`, `/promociones`, `/categorias`, `/marcas`, `/buscar`, `/categoria/:slug`, `/:id` |
| Carrito | `GET/POST/DELETE /api/cart`, `PATCH/DELETE /api/cart/:itemId` |
| Pedidos | `POST/GET /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:id/cancelar` |
| Usuarios (admin) | `GET /api/users`, `/:id`; rol, activación y baja |
| Administración | Dashboard, solicitudes de datos, productos, categorías, marcas, pedidos y contactos bajo `/api/admin` |
| Contacto | `POST /api/contact` |
| Estudio | `GET /api/studio/products`, `/rewards`; intentos y pasos |

Las rutas protegidas usan cookie JWT y CSRF con doble envío. El detalle de
códigos de error está en `src/middleware/errorHandler.js`.

## Estructura

```
api/            entrada serverless para Vercel
src/config/     entorno y conexión a MongoDB
src/controllers/ lógica de cada recurso
src/middleware/ auth, CSRF, validación, errores, seguridad
src/models/     esquemas Mongoose
src/routes/     routers de Express
src/services/   negocio reutilizable (pedidos, correo, caché…)
src/utils/      utilidades y redacción de datos sensibles
tests/          Jest + Supertest
scripts/        creación de admin, auditorías y servicio local
```

## Docker

```bash
docker build -t by-jers-backend .
docker run --rm -p 3000:3000 --env-file .env by-jers-backend
```

La imagen usa Node 22 Alpine, instala solo dependencias de producción y corre
como usuario `node`. Define `HOST=0.0.0.0` (la imagen ya lo hace) y una
`MONGODB_URI` accesible desde el contenedor.

## Despliegue

- **Vercel**: `vercel.json` enruta todo a `api/index.js`; configura las
  variables en Project → Settings → Environment Variables. `SECRETS_FROM_ENV=true`,
  `HOST=0.0.0.0`, `COOKIE_SECURE=true` y orígenes HTTPS reales.
- **Docker / VPS**: usa el `Dockerfile`; el frontend se sirve aparte (Nginx,
  Vercel o el hosting que prefieras).
- **Vista estática opcional**: solo para previsualizar el build del frontend
  desde el backend. Requiere `SERVE_STATIC=true` y `STATIC_DIR` apuntando a una
  carpeta con `index.html`. En producción normal déjalo en `false`.

## Seguridad

- No se versiona ningún `.env` real. Si una credencial se compartió fuera de su
  entorno, rótala.
- Los logs redactan tokens, cookies y datos personales.
- Las pruebas de seguridad cubren CSRF, rate limiting, cabeceras, validación y
  privacidad.

## Licencias

Dependencias con licencias permisivas (MIT/ISC/Apache-2.0). El detalle está en
`package-lock.json` y en los `LICENSE` de cada paquete instalado.
