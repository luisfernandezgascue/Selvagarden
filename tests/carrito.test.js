import test from 'node:test';
import assert from 'node:assert/strict';
import { anadir, quitar, cambiarUnidades, contar, totalCarrito, guardarCarrito, cargarCarrito, ponerAlDia } from '../src/lib/carrito.js';
import { euros } from '../src/lib/precio.js';

const a = { id: 'a', nombre: 'Monstera', precio_venta: 24.5, activo: true, plant_care: ['mucho texto'] };
const b = { id: 'b', nombre: 'Rosa', precio_venta: 3, activo: true };
const almacen = (inicial = {}) => ({ d: { ...inicial }, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } });

test('añadir dos veces el mismo producto suma unidades', () => {
  const c = anadir(anadir(anadir([], a), a, 2), b);
  assert.deepEqual(c.map((i) => i.quantity), [3, 1]);
  assert.equal(contar(c), 4);
  assert.equal(totalCarrito(c), 76.5);
  assert.equal(totalCarrito(c, 10).toFixed(2), '68.85');
});

test('cambiar y quitar; nunca más de 99 ni unidades negativas', () => {
  const c = anadir([], a);
  assert.equal(cambiarUnidades(c, 'a', 500)[0].quantity, 99);
  assert.deepEqual(cambiarUnidades(c, 'a', 0), []);
  assert.deepEqual(quitar(c, 'a'), []);
});

test('sobrevive a cerrar la app, y otro cliente no lo ve', () => {
  const s = almacen();
  guardarCarrito(s, 'cliente1', anadir([], a, 2));
  assert.deepEqual(cargarCarrito(s, 'cliente1').map((i) => [i.product.id, i.quantity]), [['a', 2]]);
  assert.deepEqual(cargarCarrito(s, 'cliente2'), []);
  assert.doesNotMatch(s.d.selva_carrito, /plant_care/);
});

test('un dato dañado o un teléfono sin almacenamiento no rompen la app', () => {
  assert.deepEqual(cargarCarrito(almacen({ selva_carrito: '{roto' }), 'c'), []);
  assert.deepEqual(cargarCarrito({ getItem() { throw new Error('bloqueado'); } }, 'c'), []);
  assert.doesNotThrow(() => guardarCarrito({ setItem() { throw new Error('lleno'); } }, 'c', []));
});

test('al volver, actualiza precios y quita lo que ya no se vende, avisando', () => {
  const guardado = anadir(anadir([], a), b, 2);
  const { carrito, avisos } = ponerAlDia(guardado, [{ ...a, precio_venta: 26 }, { ...b, activo: false }]);
  assert.deepEqual(carrito.map((i) => [i.product.id, i.product.precio_venta]), [['a', 26]]);
  assert.deepEqual(avisos, ['Monstera ha cambiado de precio.', 'Rosa ya no está disponible y lo hemos quitado.']);
  assert.deepEqual(ponerAlDia(carrito, [{ ...a, precio_venta: 26 }]).avisos, []);
});

test('precios en euros', () => {
  assert.equal(euros(24.5).replace(/\s/g, ' '), '24,50 €');
  assert.equal(euros(null).replace(/\s/g, ' '), '0,00 €');
});
