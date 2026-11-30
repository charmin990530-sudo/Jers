# By Jers

Tienda en línea y estudio de maquillaje de By Jers. El repositorio contiene dos
proyectos independientes que se comunican solo por HTTP:

```
frontend/   Angular 20 + TypeScript (SPA)
backend/    Express 4 + MongoDB + Mongoose (API REST)
```

Cada carpeta tiene su propio `package.json`, `package-lock.json`, `.env.example`,
`.gitignore`, `Dockerfile`, `README.md` y pruebas. Puedes copiarla a otro
repositorio y funcionará sin la otra.

## Inicio rápido

### Con Docker Compose (recomendado)

```bash
cp .env.example .env
# Edita .env y define un JWT_SECRET aleatorio de 64+ caracteres:
#   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
docker compose up --build
```

- Frontend: http://localhost:8080
- API: http://localhost:3000
- Salud: http://localhost:3000/health

MongoDB corre en un volumen interno de Compose; no se publica en el host para
no chocar con un MongoDB local.

### Sin Docker

```bash
# Terminal 1 — API
cd backend
npm ci
cp .env.example .env      # edita JWT_SECRET y MONGODB_URI
npm run dev

# Terminal 2 — frontend
cd frontend
npm ci
npm start                 # http://localhost:4200
```

El frontend usa `/api` del mismo origen por defecto. Para apuntar a la API en
otro puerto, compila con `PUBLIC_API_URL` o define `window.API_BASE_URL`.

## Pruebas

```bash
# Backend: 390 pruebas (Jest + Supertest + MongoDB en memoria)
cd backend && npm test

# Frontend: 100 pruebas (Karma + Chrome Headless)
cd frontend && npm test

# Calidad
cd backend && npm run lint
cd frontend && npm run lint && npm run typecheck
```

Criterio de aceptación de la separación (API y, opcionalmente, frontend):

```bash
API_URL=http://127.0.0.1:3000 FRONTEND_URL=http://127.0.0.1:4300 \
  node scripts/smoke-test.mjs
```

El smoke test comprueba salud, catálogo, categorías, marcas, búsqueda, estudio,
carrito/pedidos sin sesión y las rutas principales del frontend. No escribe
datos salvo que se pasen `SMOKE_EMAIL` y `SMOKE_PASSWORD`.

## Variables de entorno

- Backend: todas en `backend/.env.example` (base de datos, JWT, CORS, cookies,
  rate limiting, correo, Sentry, negocio).
- Frontend: solo `PUBLIC_API_URL` en `frontend/.env.example`.
- Compose: `JWT_SECRET` y, opcionalmente, `PUBLIC_API_URL` en `.env`.

Ningún secreto real se versiona. Si una credencial se compartió fuera de su
entorno, rótala.

## Estructura del repositorio

```
frontend/              proyecto Angular independiente
backend/               proyecto Express independiente
scripts/               smoke test y contrato de despliegue (aceptación)
_revisar/              material histórico o generado en cuarentena
.github/workflows/     CI
docker-compose.yml     MongoDB + API + frontend
DIAGNOSTICO.md         análisis previo a la separación
BASELINE.md            línea base de pruebas y comportamiento
PROPUESTA.md           plan de separación aprobado
AUDITORIA.md           auditoría final (se genera al cerrar el refactor)
```

## Despliegue

- **Frontend**: Vercel (`frontend/vercel.json`) o Docker/Nginx.
- **Backend**: Vercel (`backend/vercel.json`, entrada `api/index.js`) o
  Docker/VPS.
- Define `PUBLIC_API_URL` en el frontend y los orígenes HTTPS reales en el
  backend. No se despliega automáticamente desde este repositorio.

## Documentación

- [Diagnóstico](DIAGNOSTICO.md)
- [Línea base](BASELINE.md)
- [Propuesta de arquitectura](PROPUESTA.md)
- [Frontend](frontend/README.md)
- [Backend](backend/README.md)
