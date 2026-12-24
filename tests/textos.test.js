import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { nombreProducto, detalleProducto, subfamiliasDe } from '../src/lib/producto.js';

const archivos = (dir) => readdirSync(dir, { withFileTypes: true, recursive: true })
  .filter((f) => f.isFile() && /\.(jsx?|json|html)$/.test(f.name)).map((f) => join(f.parentPath, f.name));

test('no quedan restos de Caracas, teléfonos inventados ni precios en dólares', () => {
  const malos = /Caracas|Venezuela|venezolan|es-VE|\+58|wa\.me\/58|584\d{9}|\$\$\{/;
  const dolarEnPantalla = />\s*\$[{<\d]/; // en JSX, «>${…}» pinta un $ delante
  for (const f of [...archivos('src'), ...archivos('api'), 'public/manifest.json', 'index.html']) {
    const linea = readFileSync(f, 'utf8').split('\n').findIndex((l) => malos.test(l) || (f.endsWith('.jsx') && dolarEnPantalla.test(l)));
    assert.equal(linea, -1, `${f}:${linea + 1}`);
  }
});

test('el cliente no ve códigos internos', () => {
  assert.equal(nombreProducto({ nombre: 'PALMA ARECA' }), 'Palma areca');
  assert.equal(nombreProducto({ nombre: 'HERSTERA XL' }), 'Herstera XL');
  assert.equal(detalleProducto({ color: '00', talla: 'P17' }), 'Maceta de 17 cm');
  assert.equal(detalleProducto({ color: 'BL', talla: 'P27' }), 'Blanco · Maceta de 27 cm');
  assert.equal(detalleProducto({ color: 'RO', talla: 'ST' }), '');
});

test('los filtros salen de los productos: ninguno queda vacío', () => {
  const p = (slug, orden, familia) => ({ subfamily: { slug, nombre: slug, orden, family: { slug: familia } } });
  const lista = [p('follaje', 2, 'flores'), p('flores-cortadas', 1, 'flores'), p('flores-cortadas', 1, 'flores'), p('interior', 1, 'plantas'), {}];
  assert.deepEqual(subfamiliasDe(lista, 'flores').map((s) => s.slug), ['flores-cortadas', 'follaje']);
});
