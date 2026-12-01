import { readFileSync, writeFileSync } from 'node:fs';
const index = new URL('../dist/angular/browser/index.html', import.meta.url);
let html = readFileSync(index, 'utf8');

const escapeAttr = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

// En producción (Vercel) no inyectamos meta api-base-url: la app usa /api
// mismo origen + proxy. Local/Docker conserva la inyección con PUBLIC_API_URL.
const raw = process.env.PUBLIC_API_URL;
if (raw && process.env.VERCEL_ENV !== 'production') {
  const api = new URL(raw);
  if (!['http:', 'https:'].includes(api.protocol) || api.username || api.password || api.search || api.hash || (api.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(api.hostname))) {
    throw new Error('PUBLIC_API_URL debe ser HTTPS (HTTP solo para localhost), sin credenciales ni query');
  }
  html = html.replace('</head>', `<meta name="api-base-url" content="${escapeAttr(api.href)}"></head>`);
}

// Firebase Web config no es secreto. Service account siempre va server-side.
const firebaseRaw = process.env.PUBLIC_FIREBASE_CONFIG;
if (firebaseRaw) {
  let config;
  try {
    config = JSON.parse(firebaseRaw);
  } catch {
    throw new Error('PUBLIC_FIREBASE_CONFIG debe ser JSON válido');
  }
  for (const key of ['apiKey', 'authDomain', 'projectId', 'appId']) {
    if (!config[key] || typeof config[key] !== 'string') {
      throw new Error(`PUBLIC_FIREBASE_CONFIG requiere ${key}`);
    }
  }
  const encoded = escapeAttr(JSON.stringify(config));
  html = html.replace('</head>', `<meta name="firebase-config" content="${encoded}"></head>`);
}

writeFileSync(index, html);
