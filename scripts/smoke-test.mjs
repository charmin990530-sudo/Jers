#!/usr/bin/env node
/**
 * smoke-test.mjs — criterio de aceptación del refactor.
 *
 * Verifica que la API y, si se indica, el frontend sigan respondiendo igual
 * que en BASELINE.md. No escribe datos salvo que se pidan las pruebas
 * autenticadas con SMOKE_EMAIL / SMOKE_PASSWORD (un login crea sesión).
 *
 * Uso:
 *   node scripts/smoke-test.mjs
 *   API_URL=http://127.0.0.1:3000 FRONTEND_URL=http://127.0.0.1:4300 node scripts/smoke-test.mjs
 *   SMOKE_EMAIL=... SMOKE_PASSWORD=... node scripts/smoke-test.mjs
 */

const API_URL = (process.env.API_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const FRONTEND_URL = (process.env.FRONTEND_URL || '').replace(/\/+$/, '');
const EMAIL = process.env.SMOKE_EMAIL || '';
const PASSWORD = process.env.SMOKE_PASSWORD || '';

const resultados = [];
let fallos = 0;

const ok = (nombre, detalle = '') => {
  resultados.push({ estado: 'OK', nombre, detalle });
  console.log(`OK   ${nombre}${detalle ? ` — ${detalle}` : ''}`);
};
const fallo = (nombre, detalle) => {
  fallos += 1;
  resultados.push({ estado: 'FALLA', nombre, detalle });
  console.log(`FALLA ${nombre} — ${detalle}`);
};

const cookies = new Map();
const guardarCookies = respuesta => {
  const lista = typeof respuesta.headers.getSetCookie === 'function'
    ? respuesta.headers.getSetCookie()
    : [respuesta.headers.get('set-cookie')].filter(Boolean);
  for (const linea of lista) {
    const [par] = linea.split(';');
    const indice = par.indexOf('=');
    if (indice > 0) cookies.set(par.slice(0, indice).trim(), par.slice(indice + 1).trim());
  }
};
const cookieHeader = () => [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');

const pedir = async (ruta, opciones = {}) => {
  const headers = { accept: 'application/json', ...(opciones.headers || {}) };
  if (cookies.size) headers.cookie = cookieHeader();
  const respuesta = await fetch(`${opciones.base ?? API_URL}${ruta}`, { ...opciones, headers });
  guardarCookies(respuesta);
  const texto = await respuesta.text();
  let cuerpo = null;
  try { cuerpo = texto ? JSON.parse(texto) : null; } catch { cuerpo = texto; }
  return { status: respuesta.status, cuerpo, headers: respuesta.headers };
};

const esperar = async (nombre, fn) => {
  try {
    const detalle = await fn();
    ok(nombre, detalle);
  } catch (error) {
    fallo(nombre, error.message);
  }
};

const afirmar = (condicion, mensaje) => {
  if (!condicion) throw new Error(mensaje);
};

const json = async (ruta, statusEsperado, validar) => {
  const r = await pedir(ruta);
  afirmar(r.status === statusEsperado, `esperaba ${statusEsperado}, recibió ${r.status}`);
  afirmar(r.cuerpo && typeof r.cuerpo === 'object', 'respuesta no es JSON');
  if (validar) validar(r.cuerpo);
  return r;
};

const arrancar = async () => {
  console.log(`Smoke test By Jers — API ${API_URL}${FRONTEND_URL ? ` · frontend ${FRONTEND_URL}` : ''}\n`);

  let primerProducto = null;
  let primeraCategoria = null;

  await esperar('GET /api/health', async () => {
    const r = await json('/api/health', 200, c => {
      afirmar(c.success === true, 'success no es true');
      afirmar(typeof c.timestamp === 'string', 'falta timestamp');
    });
    return `database=${r.cuerpo.database ?? 'n/d'}`;
  });

  await esperar('GET /api/products', async () => {
    const r = await json('/api/products?limit=2', 200, c => {
      afirmar(Array.isArray(c.products), 'products no es arreglo');
      afirmar(c.products.length === 2, `esperaba 2 productos, hay ${c.products.length}`);
      afirmar(typeof c.total === 'number', 'falta total');
    });
    primerProducto = r.cuerpo.products[0];
    return `${r.cuerpo.total} productos`;
  });

  await esperar('GET /api/products/featured', async () => {
    const r = await json('/api/products/featured', 200, c => afirmar(Array.isArray(c.products) && c.products.length > 0, 'sin destacados'));
    return `${r.cuerpo.products.length} destacados`;
  });

  await esperar('GET /api/products/promociones', async () => {
    const r = await json('/api/products/promociones', 200, c => afirmar(Array.isArray(c.products), 'products no es arreglo'));
    return `${r.cuerpo.products.length} promociones`;
  });

  await esperar('GET /api/products/categorias', async () => {
    const r = await json('/api/products/categorias', 200, c => afirmar(Array.isArray(c.categories) && c.categories.length > 0, 'sin categorías'));
    primeraCategoria = r.cuerpo.categories[0];
    return `${r.cuerpo.categories.length} categorías`;
  });

  await esperar('GET /api/products/marcas', async () => {
    const r = await json('/api/products/marcas', 200, c => afirmar(Array.isArray(c.brands) && c.brands.length > 0, 'sin marcas'));
    return `${r.cuerpo.brands.length} marcas`;
  });

  await esperar('GET /api/products/buscar?q=labial', async () => {
    const r = await json('/api/products/buscar?q=labial', 200, c => afirmar(Array.isArray(c.products), 'products no es arreglo'));
    return `${r.cuerpo.products.length} resultados`;
  });

  if (primeraCategoria?.slug) {
    await esperar(`GET /api/products/categoria/${primeraCategoria.slug}`, async () => {
      const r = await json(`/api/products/categoria/${encodeURIComponent(primeraCategoria.slug)}`, 200, c => afirmar(Array.isArray(c.products), 'products no es arreglo'));
      return `${r.cuerpo.products.length} productos`;
    });
  }

  if (primerProducto?._id) {
    await esperar(`GET /api/products/${primerProducto._id}`, async () => {
      const r = await json(`/api/products/${encodeURIComponent(primerProducto._id)}`, 200, c => afirmar(c.product?._id === primerProducto._id, 'producto distinto'));
      return r.cuerpo.product?.nombre || 'producto';
    });
  }

  await esperar('GET /api/studio/products', async () => {
    const r = await json('/api/studio/products', 200, c => afirmar(Array.isArray(c.products), 'products no es arreglo'));
    return `${r.cuerpo.products.length} productos de estudio`;
  });

  await esperar('GET /api/auth/csrf', async () => {
    const r = await json('/api/auth/csrf', 200, c => afirmar(typeof c.csrfToken === 'string' && c.csrfToken.length > 20, 'token inválido'));
    return 'token emitido';
  });

  await esperar('GET /api/cart sin sesión → 401', async () => {
    await json('/api/cart', 401, c => afirmar(c.error?.code === 'UNAUTHENTICATED', `código ${c.error?.code}`));
    return 'protegido';
  });

  await esperar('GET /api/orders sin sesión → 401', async () => {
    await json('/api/orders', 401, c => afirmar(c.error?.code === 'UNAUTHENTICATED', `código ${c.error?.code}`));
    return 'protegido';
  });

  await esperar('GET /api/no-existe → 404 JSON', async () => {
    await json('/api/no-existe', 404, c => afirmar(c.error?.code === 'NOT_FOUND', `código ${c.error?.code}`));
    return '404 controlado';
  });

  if (EMAIL && PASSWORD) {
    await esperar('POST /api/auth/login', async () => {
      const csrf = await pedir('/api/auth/csrf');
      const token = csrf.cuerpo?.csrfToken;
      afirmar(token, 'sin token CSRF');
      const r = await pedir('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-csrf-token': token },
        body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
      });
      afirmar(r.status === 200, `esperaba 200, recibió ${r.status}`);
      afirmar(r.cuerpo?.success === true, 'login sin success');
      return r.cuerpo?.user?.email ? `sesión de ${r.cuerpo.user.email}` : 'sesión creada';
    });

    await esperar('GET /api/auth/me con sesión', async () => {
      const r = await json('/api/auth/me', 200, c => afirmar(c.user?.email, 'sin usuario'));
      return r.cuerpo.user.email;
    });

    await esperar('GET /api/cart con sesión', async () => {
      const r = await json('/api/cart', 200, c => afirmar(Array.isArray(c.cart?.items) || Array.isArray(c.items), 'carrito sin items'));
      return 'carrito accesible';
    });

    await esperar('POST /api/auth/logout', async () => {
      const token = (await pedir('/api/auth/csrf')).cuerpo?.csrfToken;
      const r = await pedir('/api/auth/logout', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-csrf-token': token },
        body: '{}',
      });
      afirmar([200, 204].includes(r.status), `esperaba 200/204, recibió ${r.status}`);
      return 'sesión cerrada';
    });
  }

  if (FRONTEND_URL) {
    const rutas = ['/', '/tienda', '/catalogo/maquillaje', '/carrito', '/login', '/register', '/contacto', '/looks', '/estudio', '/admin'];
    for (const ruta of rutas) {
      await esperar(`FRONTEND ${ruta}`, async () => {
        const respuesta = await fetch(`${FRONTEND_URL}${ruta}`, { headers: { accept: 'text/html' } });
        afirmar(respuesta.status === 200, `esperaba 200, recibió ${respuesta.status}`);
        const tipo = respuesta.headers.get('content-type') || '';
        afirmar(tipo.includes('text/html'), `content-type ${tipo}`);
        const html = await respuesta.text();
        afirmar(html.includes('<app-root') || html.includes('<!doctype html'), 'HTML sin app');
        return '200 HTML';
      });
    }
  }

  console.log(`\n${resultados.length - fallos}/${resultados.length} comprobaciones OK`);
  if (fallos) {
    console.log(`\n${fallos} fallo(s).`);
    process.exitCode = 1;
  }
};

arrancar().catch(error => {
  console.error(`\nSmoke test interrumpido: ${error.message}`);
  process.exitCode = 1;
});
