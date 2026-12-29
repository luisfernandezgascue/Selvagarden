import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FALLOS_CASA, codigoBonito, codigoDelEnlace, enlaceDeCasa, guardarInvitacion, hechoPorOtro, limpiarCodigo, listaNombres, mensajeInvitacion, olvidarInvitacion, posiblesRepetidas, repartoAlSalir, seAdelanto, verInvitacion } from '../src/lib/casa-datos.js';

const CASA = { miembros: [{ id: 'l', nombre: 'Luis' }, { id: 'g', nombre: 'Gaby' }] };

test('el código se lee bien aunque se escriba de cualquier manera', () => {
  for (const t of ['abc234', 'ABC 234', ' abc-234 ', 'ABC2345XYZ']) assert.equal(limpiarCodigo(t), 'ABC234');
  assert.equal(codigoBonito('ABC234'), 'ABC 234'); assert.equal(limpiarCodigo(null), '');
});

test('el enlace lleva el código detrás de la almohadilla y nada más vale', () => {
  const e = enlaceDeCasa('ABC234', 'https://x.test'); assert.equal(e, 'https://x.test/#casa=ABC234'); assert.equal(codigoDelEnlace(new URL(e).hash), 'ABC234'); assert.equal(new URL(e).search, '');
  for (const h of ['', '#casa=ABC', '#access_token=abc234', '#otra=ABC234']) assert.equal(codigoDelEnlace(h), null);
  assert.match(mensajeInvitacion('ABC234', 'https://x.test'), /https:\/\/x\.test\/#casa=ABC234\n[\s\S]*ABC 234/);
});

test('la invitación aguanta hasta crear la cuenta y caduca a los dos días', () => {
  const m = new Map(); const almacen = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  assert.equal(guardarInvitacion(almacen, '#nada', 0), false); assert.equal(verInvitacion(almacen, 0), null);
  assert.equal(guardarInvitacion(almacen, '#casa=ABC234', 0), true); assert.equal(verInvitacion(almacen, 47 * 3600e3), 'ABC234'); assert.equal(verInvitacion(almacen, 49 * 3600e3), null);
  olvidarInvitacion(almacen); assert.equal(verInvitacion(almacen, 0), null);
  const roto = { getItem() { throw new Error('modo privado'); }, setItem() { throw new Error('modo privado'); }, removeItem() { throw new Error('x'); } };
  assert.equal(guardarInvitacion(roto, '#casa=ABC234'), true); assert.equal(verInvitacion(roto), null); olvidarInvitacion(roto);
});

test('se dice quién ha cuidado cada planta, y nunca lo propio como si fuera de otro', () => {
  const h = [{ planta_id: 'p', customer_id: 'g', que: 'mirada' }, { planta_id: 'p', customer_id: 'g', que: 'riego' }, { planta_id: 'q', customer_id: 'l', que: 'riego' }, { planta_id: 'z', customer_id: 'ex', que: 'abono' }];
  assert.equal(hechoPorOtro(h, 'p', CASA, 'l'), 'Gaby la regó hoy'); assert.equal(hechoPorOtro(h, 'q', CASA, 'l'), null); assert.equal(hechoPorOtro(h, 'z', CASA, 'l'), 'Alguien la abonó hoy'); assert.equal(hechoPorOtro([], 'p', null, 'l'), null);
  assert.equal(seAdelanto({ customer_id: 'g', que: 'riego' }, CASA, 'l'), 'Gaby se te ha adelantado: ya la ha regado.');
  for (const u of [null, { customer_id: 'l', que: 'riego' }, { customer_id: null, que: 'riego' }]) assert.match(seAdelanto(u, CASA, 'l'), /ha cambiado mientras la mirabas/);
});

test('solo se pregunta «¿es la misma?» por plantas de la misma especie y de personas distintas', () => {
  const p = (id, customer_id, especie) => ({ id, customer_id, especie });
  const todas = [p('1', 'l', 'potos'), p('2', 'l', 'potos'), p('3', 'g', 'potos'), p('4', 'g', null), p('5', 'l', null), p('6', 'g', 'aloe')];
  assert.deepEqual(posiblesRepetidas(todas, 'l').map((x) => x.map((y) => y.id)), [['1', '3']]); assert.deepEqual(posiblesRepetidas(todas, 'g').map((x) => x.map((y) => y.id)), [['3', '1']]);
  const r = repartoAlSalir(todas, 'g'); assert.deepEqual([r.conmigo.length, r.seQuedan.length], [3, 3]);
  assert.equal(listaNombres(['Luis']), 'Luis'); assert.equal(listaNombres(['Luis', 'Gaby', 'Ana']), 'Luis, Gaby y Ana');
});

test('cada fallo que devuelve la base de datos tiene su frase, y ninguna frase sobra', () => {
  const sql = readFileSync('supabase/migrations/20261229_casa_compartida.sql', 'utf8');
  const fallos = new Set([...sql.matchAll(/'error', '(\w+)'/g)].map((m) => m[1])); assert.deepEqual([...fallos].sort(), Object.keys(FALLOS_CASA).sort());
});
