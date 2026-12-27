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
