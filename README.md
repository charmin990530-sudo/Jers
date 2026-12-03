# By Jers

Tienda en línea de maquillaje y cuidado capilar con catálogo, cuentas, pedidos y panel de administración.

## Stack

Angular 20 + TypeScript, Node.js + Express 4, MongoDB + Mongoose, Firebase Authentication (Google) y Vercel.

## Funcionalidades

- Catálogo por categorías, marcas, búsqueda y promociones.
- Carrito, checkout y pedidos con confirmación por WhatsApp.
- Registro con correo obligatorio de confirmación antes de iniciar sesión; reenvío con correo y contraseña sin abrir sesión. Google valida el correo con su proveedor.
- Contraseñas nuevas de al menos 15 caracteres (máximo 72 bytes UTF-8), también al recuperar o cambiar la clave. Las contraseñas anteriores siguen funcionando.
- Catálogo y carrito públicos para visitantes; cuenta, checkout, pedidos y administración requieren una sesión con el correo confirmado.
- Roles de cliente y administrador, con panel para productos, categorías, marcas, pedidos, usuarios, contactos y solicitudes de datos.
- Estudio de maquillaje con premios y descuentos validados en el servidor.
- Exportación de datos y solicitudes de privacidad.

## Estructura

```
frontend/   SPA Angular (rutas lazy, guards, servicios HTTP centralizados)
backend/    API Express (routes, controllers, services, models, middleware)
scripts/    smoke test y verificación de despliegue
```

## Ejecutar en local

```bash
# API
cd backend
npm ci
cp .env.example .env      # define MONGODB_URI y JWT_SECRET
npm run dev               # http://localhost:3000

# Frontend (otra terminal)
cd frontend
npm ci
npm start                 # http://localhost:4200, proxy /api al backend
```

Variables: `backend/.env.example` y `frontend/.env.example`. No se versiona ningún secreto.

Pruebas y calidad:

```bash
cd backend && npm test && npm run lint
cd frontend && npm test && npm run lint && npm run typecheck
```

## Producción

- Frontend: https://byjers-juanda5.vercel.app
- API: https://byjers-api.vercel.app/api/products
- Salud de la API: https://byjers-api.vercel.app/api/health
