# By Jers

By Jers es una tienda de maquillaje y cuidado capilar. La bienvenida recorre una boutique al deslizar la página; desde allí puedes entrar al catálogo, explorar productos, crear una cuenta y hacer pedidos. El sitio incluye un estudio de maquillaje, un carrito y un panel para administrar la tienda.

- [Abrir la tienda](https://byjers-juanda5.vercel.app)
- [Entrar al panel de administración](https://byjers-juanda5.vercel.app/admin)

## Qué puedes hacer

El catálogo permite buscar y filtrar productos por categorías y marcas, consultar precios y disponibilidad, y ver promociones. Las cuentas de clientes deben confirmar su correo antes de iniciar sesión. También se puede entrar con Google. Las contraseñas nuevas requieren al menos 15 caracteres y admiten hasta 72 bytes UTF-8.

Los clientes pueden gestionar su perfil, direcciones y pedidos. El checkout calcula los importes y comprueba el inventario en el servidor; la confirmación del pedido continúa por WhatsApp. No es una pasarela que cobre tarjetas automáticamente.

El botón de labial/champú cambia entre tema claro y oscuro. La elección se conserva en el navegador y, si no hay una preferencia guardada, se usa la del sistema.

## Administrar la tienda

Entra con una cuenta que tenga el rol `admin` y abre `/admin`. El resumen ofrece accesos directos a las tareas habituales:

- **Productos:** buscar, recorrer las páginas, editar precio, stock y visibilidad; abrir la ficha completa o eliminar un producto del catálogo.
- **Agregar producto:** completar nombre, descripción, categoría, marca, precio, inventario e imagen. Las categorías y marcas deben estar activas.
- **Usuarios:** buscar por nombre o correo, filtrar por rol y estado, cambiar entre cliente y administrador, eliminar el acceso o reactivar una cuenta.
- **Pedidos:** consultar pedidos y gestionar sus estados.
- **Gestión:** mantener categorías y marcas, revisar mensajes de contacto y solicitudes de datos.

Eliminar un producto lo retira de la tienda; eliminar el acceso de una persona desactiva su cuenta y revoca sus sesiones. Ambos conservan el historial de pedidos. La pantalla explica el efecto y pide confirmación. No se permite eliminar la propia cuenta administrativa ni dejar la tienda sin un administrador activo. Cambiar el rol también revoca las sesiones de esa cuenta.

No hay una contraseña de administrador universal ni una clave incluida en este repositorio. Las contraseñas se guardan como hashes y no pueden leerse desde la base de datos. Si olvidas la tuya, usa [Recuperar acceso](https://byjers-juanda5.vercel.app/recuperar) con el correo de la cuenta. Para aprovisionar un administrador en una base que controles existe `backend/scripts/crear-admin.mjs`; comprueba primero a qué base apunta la configuración. La herramienta guarda el acceso en un archivo privado excluido de Git y exige una opción explícita para rotar una cuenta existente.

## Cómo está organizada

```text
frontend/src/       Pantallas Angular, componentes, estilos y acceso a la API
frontend/public/    Imágenes, atlas de la bienvenida y licencias publicadas
frontend/media/     Video fuente para regenerar la bienvenida; no se publica
frontend/scripts/   Compilación, pruebas y generación de atlas
backend/src/        API Express, validaciones, modelos y lógica de negocio
backend/tests/      Pruebas con una base de datos temporal
backend/scripts/    Herramientas de mantenimiento y pruebas aisladas
scripts/            Comprobaciones HTTP y del despliegue
```

La aplicación usa Angular 20 y TypeScript en el navegador, Express y Node.js en la API, y MongoDB con Mongoose para los datos. Firebase se usa para el acceso con Google. Frontend y API son proyectos separados en Vercel; el frontend dirige `/api/*` al backend para mantener las peticiones en el mismo origen.

## Ejecutarla en tu equipo

Necesitas Node.js 22, npm y MongoDB. Instala las dependencias de cada servicio:

```bash
npm ci --prefix backend
npm ci --prefix frontend
```

Copia `backend/.env.example` a `backend/.env` y completa la conexión a MongoDB, el secreto de sesión y los orígenes de tu entorno. `frontend/.env.example` documenta las opciones del frontend. Nunca subas archivos de entorno, claves ni accesos a Git.

En una terminal inicia la API:

```bash
cd backend
npm run dev
```

En otra inicia la web:

```bash
cd frontend
npm start -- --port 4300
```

Abre `http://localhost:4300`. El proxy local envía `/api` a `http://127.0.0.1:3000`. Para finalizar las pruebas, detén los procesos que hayas iniciado. No hace falta tener varios servidores de la aplicación a la vez.

El envío de confirmaciones requiere configurar el proveedor de correo en el backend. Que el servidor acepte un envío no demuestra que haya llegado a la bandeja: comprueba también un registro real, el correo recibido y su enlace.

## Bienvenida y rendimiento

La bienvenida utiliza 96 fotogramas agrupados en 16 atlas WebP por formato: escritorio, tablet vertical y móvil vertical. Cada visita descarga únicamente el formato que necesita. El navegador decodifica las imágenes antes de dibujarlas en canvas y prioriza el tramo que estás viendo. No descarga ni busca posiciones dentro de un video al deslizar.

La escena completa avanza con aproximadamente el 90 % de una altura de pantalla en escritorio y tablet, y el 75 % en móvil. El documento conserva su desplazamiento natural. Una interpolación breve suaviza los pasos de la rueda, se respeta la opción de reducir movimiento y ocultar la barra del navegador no fuerza un salto de scroll. En una conexión lenta se mantiene la imagen de respaldo y siempre existe acceso directo a la tienda.

Para regenerar los atlas, instala `ffmpeg` y ejecuta:

```bash
python3 frontend/scripts/generate-story.py
```

La fuente está en `frontend/media/welcome-source.mp4`. Si sustituyes los atlas, cambia también su sufijo de versión en el generador y en `bienvenida.ts`: los archivos publicados se guardan en caché durante siete días. El video fuente no forma parte de la compilación publicada.

Las rutas cargan sus componentes cuando se visitan, las imágenes de listados se cargan al acercarse a la pantalla y las consultas simultáneas de sesión comparten una misma petición. No se guardan respuestas privadas en una caché pública.

## Comprobar los cambios

```bash
npm run lint --prefix backend
npm test --prefix backend -- --runInBand
npm run lint --prefix frontend
npm run typecheck --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
node --test scripts/deployment-audit.test.mjs
```

Las pruebas del backend usan una base temporal y un coste menor de hash exclusivamente en `NODE_ENV=test`. En producción y desarrollo se conserva el coste normal. Los scripts `backend/scripts/audit-*.mjs` son herramientas de prueba, no código cargado por la tienda; su fixture crea datos ficticios y desactiva el correo.

Para comprobar respuestas HTTP sin cambiar datos, usa `scripts/smoke-test.mjs` con `API_URL` y `FRONTEND_URL`. Las pruebas visuales deben incluir escritorio, tablet vertical y horizontal, móvil, tema oscuro, rotación y movimiento reducido. La emulación de tamaños no sustituye una prueba de Safari en un iPad o iPhone físico.

## Publicar

Compila y ejecuta las comprobaciones antes de publicar. El frontend ya está vinculado al proyecto `byjers` y la API a `byjers-api`.

Desde la raíz del repositorio, publica el frontend:

```bash
vercel deploy --prod
```

Para publicar cambios del backend:

```bash
cd backend
vercel deploy --prod
```

No ejecutes el despliegue del frontend dentro de `frontend/`: el proyecto de Vercel ya tiene configurada esa carpeta como raíz. Espera a que el despliegue esté listo y verifica las rutas afectadas, los archivos nuevos y `/api/health`. Una respuesta 200 de la portada por sí sola no confirma que el cambio esté publicado.

## Licencias y atribuciones

El estudio de maquillaje adapta el almacenamiento y dibujo de capas de `Doll` y `Option` de [DollMaker, de wolfderechter](https://github.com/wolfderechter/DollMaker/blob/4fd5adcf48640e238401bb2b4dd75c3702be644c/js/canvas.js). La adaptación está en `makeup-state.ts` y `makeup-canvas.ts`. El retrato y las máscaras de maquillaje corresponden a la implementación gráfica de By Jers.

DollMaker: Copyright 2024 wolfderechter, licencia MIT. El aviso íntegro se conserva en `frontend/third_party/dollmaker/LICENSE.txt` y se publica en `/licenses/dollmaker.txt`. El extracto de referencia está en `frontend/third_party/dollmaker/source-excerpt.txt`. Los avisos legales de terceros se mantienen aunque la documentación de la app esté concentrada en este README.
