import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { CAMPOS_PRODUCTO, leerCatalogo, leerTodo } from '../src/lib/catalogo.js';

/** Base de datos de mentira que, como la de verdad, nunca devuelve más de 1.000 filas. */
function base(n, falla) {
  const pedidas = []; const filas = Array.from({ length: n }, (_, i) => ({ id: i }));
  const q = { select: (c) => { q.campos = c; return q; }, eq: () => q, order: (c) => { q.orden = c; return q; }, range: async (a, b) => { pedidas.push(a); return falla ? { data: null, error: { message: 'x' } } : { data: filas.slice(a, Math.min(b + 1, a + 1000)) }; } };
  return { q, pedidas, from: () => q };
}

test('el catálogo llega entero aunque pase de 1.000 productos', async () => {
  for (const [n, vueltas] of [[0, 1], [131, 1], [1000, 2], [2500, 3]]) {
    const db = base(n); const r = await leerCatalogo(db);
    assert.equal(r.length, n); assert.equal(new Set(r.map((p) => p.id)).size, n); assert.equal(db.pedidas.length, vueltas); assert.equal(db.q.orden, 'id');
  }
});

test('si una página falla, no se enseña medio catálogo', async () => {
  await assert.rejects(leerTodo(() => base(5, true).q));
});

test('cada pantalla pide los datos del producto por su nombre', () => {
  assert.doesNotMatch(CAMPOS_PRODUCTO, /\*/);
  for (const f of ['src/lib', 'src/screens', 'src/context'].flatMap((d) => readdirSync(d).map((x) => `${d}/${x}`))) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /from\('products'\)\s*\.select\(\s*['"`]\s*\*/, f);
  }
});
