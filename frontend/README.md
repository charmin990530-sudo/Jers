# By Jers — Frontend (Angular 20)

Aplicación de tienda y estudio de maquillaje de By Jers. Es un proyecto Angular
independiente: no necesita el código del backend para compilar ni para correr
en desarrollo, solo una API disponible.

## Requisitos

- Node.js 22 (ver `.nvmrc` si existe) y npm 10+.
- Chrome/Chromium para las pruebas de Karma.

## Instalación

```bash
npm ci
```

Si npm bloquea los scripts de instalación de dependencias nativas
(`lmdb`, `msgpackr-extract`, `@parcel/watcher`, `esbuild`), ejecuta una vez:

```bash
npm install-scripts approve
```

## Desarrollo

```bash
npm start          # ng serve en http://localhost:4200
```

Por defecto la app llama a `/api` en el mismo origen. Para apuntar a otra API:

```bash
PUBLIC_API_URL=http://localhost:3000 npm run build   # build con meta etiqueta
```

En desarrollo también puedes definir `window.API_BASE_URL` antes de cargar la
app o editar la meta etiqueta `api-base-url` del `index.html`.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm start` | Servidor de desarrollo Angular. |
| `npm run build` | Build de producción en `dist/angular/browser` e inyección de `PUBLIC_API_URL`. |
| `npm run watch` | Build de desarrollo en modo vigilancia. |
| `npm test` | Pruebas unitarias con Karma + Chrome Headless. |
| `npm run typecheck` | TypeScript estricto sobre app y specs. |
| `npm run lint` | ESLint + Angular ESLint sobre `.ts` y `.html`. |

## Variables de entorno

Solo hay una variable de build:

| Variable | Obligatoria | Descripción |
|---|---|---|
| `PUBLIC_API_URL` | No | URL absoluta de la API. Si falta, la app usa el mismo origen (`/api`). |

No hay secretos en el frontend. Todo lo que se compila es público.

## Estructura

```
src/app/core/          servicios singleton (API, auth, carrito, SEO…)
src/app/pages/         páginas públicas, privadas y de administración
src/app/shared/        componentes, directivas y datos compartidos
public/                imágenes, video, fuentes y licencias
scripts/               build, pruebas y utilidades de video/render
docs/                  fichas de generación del avatar y la boutique
third_party/           licencia y procedencia de Dollmaker
```

## Pruebas y calidad

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Las pruebas unitarias cubren servicios y componentes principales. El build de
producción debe terminar sin errores y generar `dist/angular/browser`.

## Docker

```bash
docker build -t by-jers-frontend .
docker run --rm -p 8080:80 by-jers-frontend
```

Para compilar contra una API concreta:

```bash
docker build --build-arg PUBLIC_API_URL=https://api.byjers.com -t by-jers-frontend .
```

La imagen final es Nginx sirviendo los estáticos con fallback de SPA y las
cabeceras de seguridad equivalentes a `vercel.json`.

## Despliegue

- **Vercel**: `vercel.json` ya define build, salida `dist/angular/browser`,
  rewrites de SPA y cabeceras. Define `PUBLIC_API_URL` en el proyecto.
- **Nginx / Docker**: usa el `Dockerfile` incluido. El backend se despliega
  aparte; esta imagen no proxya `/api`.

## Licencias

El aviso de terceros está en `THIRD_PARTY_NOTICES.md` y la licencia de
Dollmaker en `third_party/dollmaker/LICENSE.md`.
