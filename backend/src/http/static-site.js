import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { SERVE_STATIC } from '../config/env.js';
import { isPrivateStaticPath } from '../middleware/staticSecurity.js';
import { notFound } from '../middleware/errorHandler.js';

/** Optional local preview; production API runs with SERVE_STATIC=false. */
export function mountStaticSite(app) {
const PUBLIC_DIR = process.env.STATIC_DIR || resolve(dirname(fileURLToPath(import.meta.url)), '../../../frontend/dist/angular/browser');

// 404 de la API: JSON, como espera cualquier cliente de API.
app.use('/api', notFound);

if (SERVE_STATIC) {
  // Los archivos privados se rechazan antes de poder servir sus bytes.
  const pagina404 = (req, res) => {
    res.status(404).type('text/plain; charset=utf-8').send('Página no encontrada');
  };

  app.use((req, res, next) => {
    if (!isPrivateStaticPath(req.path)) return next();
    return pagina404(req, res);
  });

  const staticOptions = {
    // Los .html/.css/.js se revalidan siempre: si se corrige una pagina y se
    // reinicia, el navegador no debe quedarse con la version vieja cacheada.
    setHeaders: (res, filePath) => {
      if (/\.(?:html|css|js)$/.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }
    },
    // `dotfiles: 'deny'` cubre el caso de un archivo que empieza por punto; lo
    // cubre también el filtro de archivos privados como defensa adicional.
    dotfiles: 'deny',
    // Si el archivo no esta o esta denegado, la peticion sigue hasta la pagina
    // 404 del sitio en vez de cortar aqui.
    fallthrough: true,
    index: false,
  };

  app.use(express.static(PUBLIC_DIR, staticOptions));

  // Raiz -> index.html (express.static con index:false no lo hace).
  app.get('/', (req, res, next) => {
    res.sendFile(join(PUBLIC_DIR, 'index.html'), err => { if (err) next(); });
  });

  // La bienvenida original ahora vive dentro de Angular; conservar su enlace.
  app.get(/^\/(?:index|bienvenida|login|register|checkout|carrito|mis-pedidos|mi-perfil|mis-direcciones|contacto|reset-password|recuperar|producto|resenas|maquillaje|cabello|admin\/(?:dashboard|productos|pedidos|usuarios|categorias|marcas))\.html$/, (req, res, next) => {
    res.sendFile(join(PUBLIC_DIR, 'index.html'), err => { if (err) next(); });
  });

  // Fallback de la SPA Angular: las rutas del router deben devolver index.html
  // al abrirse o recargarse directamente (por ejemplo /catalogo/maquillaje).
  // Los recursos con extensión siguen pasando al 404 estático para no devolver
  // HTML cuando falte un .js, .css, imagen u otro archivo.
  app.get(/.*/, (req, res, next) => {
    if (!req.accepts('html') || /\/[^/]*\.[^/]*$/.test(req.path)) return next();
    res.sendFile(join(PUBLIC_DIR, 'index.html'), err => { if (err) next(); });
  });

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/')) return next();
    pagina404(req, res);
  });
} else {
  app.use(notFound);
}

}
