import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const vercel = json('../frontend/vercel.json');
test('rutas públicas y caché de imágenes', () => {
  assert.ok(vercel.rewrites.some(r => r.source === '/estudio' && r.destination === '/index.html'));
  const headers = vercel.headers.find(r => r.source === '/img/(.*)').headers;
  assert.equal(headers.find(h => h.key === 'Cache-Control').value, 'public, max-age=0, must-revalidate');
});
test('las reglas versionadas del juego coinciden en ambos despliegues', () => {
  assert.deepEqual(json('../backend/src/data/makeup-rules.json'), json('../frontend/src/app/shared/data/makeup-rules.json'));
});
test('cada servicio tiene manifiesto y lock independientes', () => {
  for (const service of ['frontend', 'backend']) {
    const pkg = json(`../${service}/package.json`);
    const lock = json(`../${service}/package-lock.json`);
    assert.equal(pkg.name, lock.name);
    assert.deepEqual(pkg.dependencies, lock.packages[''].dependencies);
    assert.deepEqual(pkg.devDependencies, lock.packages[''].devDependencies);
    assert.equal(pkg.workspaces, undefined);
  }
});
