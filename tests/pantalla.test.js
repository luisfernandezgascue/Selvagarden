import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const pantallas = ['src/App.jsx', 'src/components.jsx', ...readdirSync(new URL('../src/screens', import.meta.url)).map((f) => `src/screens/${f}`)];

test('las pantallas miden con --alto: con 100dvh, el iPhone deja un hueco debajo de la barra', () => {
  for (const f of pantallas) assert.ok(!leer(f).includes('100dvh'), `${f} usa 100dvh`);
  const css = leer('src/styles.css');
  assert.match(css, /\(display-mode: standalone\)[^{]*\{\s*:root \{ --alto: min\(100lvh, calc\(100dvh \+ env\(safe-area-inset-top, 0px\)\)\); \}/);
  assert.match(css, /html, body, #root \{[^}]*min-height: var\(--alto\)/); // sin esto en la raíz, el iPhone no llega al borde
  assert.match(css, /\.screen-root \{\s*height: var\(--alto\)/);
});

test('los logos que se piden existen', () => {
  for (const f of pantallas) for (const [, ruta] of leer(f).matchAll(/["'`](\/brand\/[^"'`?]+)/g)) assert.ok(existsSync(new URL(`../public${ruta}`, import.meta.url)), `${f}: ${ruta}`);
});

test('el icono de la app es un PNG opaco del tamaño que dice: el iPhone no admite SVG', () => {
  const png = (ruta) => { const b = readFileSync(`public${ruta}`); assert.equal(b.toString('latin1', 1, 4), 'PNG', ruta); return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20), color: b[25] }; };
  const [, ruta] = /rel="apple-touch-icon"[^>]*href="([^"]+)"/.exec(readFileSync('index.html', 'utf8')); assert.deepEqual(png(ruta), { ancho: 180, alto: 180, color: 2 }); // 2: sin transparencia
  for (const i of JSON.parse(readFileSync('public/manifest.json', 'utf8')).icons) { const p = png(i.src); assert.equal(`${p.ancho}x${p.alto}`, i.sizes); assert.equal(p.color, 2); }
});
