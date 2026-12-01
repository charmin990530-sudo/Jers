import { readFileSync, writeFileSync } from 'node:fs';
const index = new URL('../dist/angular/browser/index.html', import.meta.url);
const raw = process.env.PUBLIC_API_URL;
// En producción (Vercel) no inyectamos meta api-base-url: la app usa /api
// mismo origen + proxy. Local/Docker conserva la inyección con PUBLIC_API_URL.
if (raw && process.env.VERCEL_ENV !== 'production') {
  const api = new URL(raw);
  if (!['http:', 'https:'].includes(api.protocol) || api.username || api.password || api.search || api.hash || (api.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(api.hostname))) {
    throw new Error('PUBLIC_API_URL debe ser HTTPS (HTTP solo para localhost), sin credenciales ni query');
  }
  const escaped = api.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  writeFileSync(index, readFileSync(index, 'utf8').replace('</head>', `<meta name="api-base-url" content="${escaped}"></head>`));
}
