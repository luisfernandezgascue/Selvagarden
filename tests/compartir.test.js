import test from 'node:test';
import assert from 'node:assert/strict';
import { datosCompartir, esId } from '../src/lib/compartir.js';
import { paginaProducto } from '../api/compartir.js';

const p = { id: '043a0db2-4423-4f00-8000-000000000001', nombre: 'MONSTERA', color: 'VE', talla: 'P17', precio_venta: 24.5, imagen_url: 'https://ejemplo.es/a.jpg', precio_compra: 9.99 };

test('el enlace compartido es público y corto', () => {
  const d = datosCompartir(p, 'https://x.es');
  assert.equal(d.url, `https://x.es/p/${p.id}`);
  assert.match(d.text, /Monstera · Verde · Maceta de 17 cm/);
});

test('la página enseña foto, nombre y precio, y nunca el coste', () => {
  const h = paginaProducto(p);
  assert.match(h, /og:title" content="Monstera"/); assert.match(h, /og:image" content="https:\/\/ejemplo\.es\/a\.jpg"/);
  assert.match(h, /24,50/); assert.doesNotMatch(h, /9[.,]99/);
  assert.match(h, new RegExp(`/\\?producto=${p.id}`));
});

test('un texto con código no se ejecuta en la página', () => {
  const h = paginaProducto({ ...p, nombre: '"><script>x</script>', descripcion: '<img onerror=x>', imagen_url: 'javascript:x' });
  assert.doesNotMatch(h, /<script/i); assert.doesNotMatch(h, /<img onerror/); assert.doesNotMatch(h, /javascript:/);
});

test('producto que no existe: página amable', () => {
  assert.match(paginaProducto(null), /ya no está disponible/);
  assert.ok(esId(p.id)); assert.ok(!esId('1 or 1=1')); assert.ok(!esId(undefined));
});
