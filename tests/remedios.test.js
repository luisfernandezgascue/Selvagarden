import test from 'node:test';
import assert from 'node:assert/strict';
import { NECESIDADES, PEDIR_NECESITA, esFitosanitario, nombreRemedio, remediosPara, separarNecesita } from '../src/lib/remedios.js';
import { SINTOMAS } from '../src/lib/sintomas.js';

const p = (id, nombre, precio_venta, mas = {}) => ({ id, sku: `5-XX-${id}`, nombre, precio_venta, activo: true, ...mas });
const saco = (id, litros, precio, estilo = 'universal') => p(id, `SUSTRATO ${litros}`, precio, { tipo: 'sustrato', estilo, litros });
const maceta = (id, diametro_cm, precio, mas = {}) => p(id, `MACETA ${id}`, precio, { tipo: 'maceta', estilo: 'barro', diametro_cm, lugares: ['interior', 'terraza'], ...mas });
const CATALOGO = [saco('s5', 5, 6), saco('s20', 20, 18), saco('s50', 50, 12), saco('c5', 5, 7, 'cactus'),
  maceta('m12', 12, 8), maceta('m17', 17, 14), maceta('m17cara', 17, 28), maceta('m27', 27, 22), maceta('cesta', 15, 5, { estilo: 'cesta' }), maceta('fuera', 16, 4, { lugares: ['terraza'] }),
  p('tij', 'TIJERAS', 18), p('reg', 'REGADERA', 12), p('kit', 'RIEGO KIT', 22), p('per', 'PERLITA', 4),
  p('liq', 'FERTILIQ', 9, { tipo: 'abono', estilo: 'liquido' }), p('gra', 'FERTGRAN', 8, { tipo: 'abono', estilo: 'granulado' })];
const elegir = (necesita, ctx = {}, cat = CATALOGO) => remediosPara(necesita, cat, { hoy: '2027-05-10', ...ctx }).map((r) => r.producto.id);

test('la línea de la IA no la ve el cliente y solo pasan palabras de la lista', () => {
  const t = 'Es un potos.\nRiega menos.\n\nNECESITA: drenaje, Tierra';
  assert.deepEqual(separarNecesita(t), { result: 'Es un potos.\nRiega menos.', necesita: ['drenaje', 'tierra'] });
  assert.deepEqual(separarNecesita('Hola.\n«NECESITA: poda, poda»'), { result: 'Hola.', necesita: ['poda'] });
  for (const mala of ['nada', 'insecticida, fungicida', '', 'constructor, toString']) assert.deepEqual(separarNecesita(`Hola.\nNECESITA: ${mala}`), { result: 'Hola.', necesita: [] });
  assert.deepEqual(separarNecesita('Necesita: más luz.\nNECESITA: abono, poda, riego'), { result: 'Necesita: más luz.', necesita: ['abono', 'poda'] }); // dos como mucho, y una frase del texto se queda
  assert.deepEqual(separarNecesita('Tu planta necesita: agua.'), { result: 'Tu planta necesita: agua.', necesita: [] }); // una frase normal se queda
  for (const n of Object.keys(NECESIDADES)) assert.ok(PEDIR_NECESITA.includes(n));
});

test('los fitosanitarios no salen nunca, ni mal etiquetados', () => {
  const malos = [p('1', 'FUNGICIDA', 1), { ...p('2', 'Otra cosa', 1), sku: '5-FU-5010-00-250' }, p('3', 'TIJERAS Y MÁS', 1, { descripcion: 'Incluye insecticida orgánico' }), p('4', 'Aceite de Neem', 1),
    p('5', 'SUSTRATO', 1, { subfamily: { slug: 'productos-fitosanitarios' } })].map((x) => ({ ...x, tipo: 'abono', estilo: 'liquido' }));
  for (const m of malos) assert.equal(esFitosanitario(m), true, m.nombre);
  assert.deepEqual(elegir(['abono'], {}, malos), []); assert.deepEqual(elegir(['poda'], {}, malos), []);
  for (const b of CATALOGO) assert.equal(esFitosanitario(b), false, b.nombre);
});

test('la tierra va con la planta y con el tamaño de su maceta', () => {
  assert.deepEqual(elegir(['tierra']), ['s5']);
  assert.deepEqual(elegir(['tierra'], { especie: { slug: 'aloe' } }), ['c5']);
  assert.deepEqual(elegir(['tierra'], { planta: { maceta: 'grande' }, zona: { fuera: false } }), ['s20']);
  assert.deepEqual(elegir(['tierra'], { planta: { maceta: 'grande' }, zona: { fuera: true } }), ['s50']);
});

test('una maceta solo si sabemos que es la medida siguiente', () => {
  assert.deepEqual(elegir(['maceta'], { planta: { maceta: 'pequena' }, zona: { fuera: false } }), ['m17']); // ni la cesta ni la que es solo de exterior
  assert.deepEqual(elegir(['maceta'], { planta: { maceta: 'pequena' }, zona: { fuera: true } }), ['fuera']);
  for (const m of ['mediana', 'grande', 'suelo', null]) assert.deepEqual(elegir(['maceta'], { planta: { maceta: m } }), []);
  assert.deepEqual(elegir(['maceta']), []);
});

test('abono, solo en su época y nunca a una planta que está mal', () => {
  assert.deepEqual(elegir(['abono']), ['liq']);
  assert.deepEqual(elegir(['abono'], { hoy: '2026-12-27' }), []);
  assert.deepEqual(elegir(['abono'], { planta: { estado: 'regular' } }), []);
  assert.deepEqual(elegir(['abono'], { hoy: '2026-12-27', especie: { slug: 'x', abono_cada: 30, abono_desde: 10, abono_hasta: 2 } }), ['liq']);
});

test('sin el producto adecuado no se enseña otro, y nada sin precio o retirado', () => {
  assert.deepEqual(elegir(['poda', 'riego']), ['tij', 'reg']); assert.deepEqual(elegir(['drenaje']), ['per']);
  assert.deepEqual(elegir(['poda'], {}, [p('t', 'TIJERAS', 0)]), []); assert.deepEqual(elegir(['poda'], {}, [p('t', 'TIJERAS', 5, { activo: false })]), []);
  assert.deepEqual(elegir(['inventado', 'poda']), ['tij']); assert.deepEqual(remediosPara(undefined, undefined, undefined), []);
});

test('la guía sin foto solo pide cosas de la lista, y con bichos no vende nada', () => {
  for (const s of SINTOMAS) for (const o of s.opciones) {
    for (const n of o.necesita || []) assert.ok(NECESIDADES[n], `${s.id}-${o.id}: ${n}`);
    if (s.id === 'bichos') assert.equal(o.necesita, undefined);
  }
});

test('el nombre se entiende', () => {
  assert.equal(nombreRemedio(p('a', 'SUSTRATO U', 6, { descripcion: 'Sustrato universal 5L' })), 'Sustrato universal, 5 L');
  assert.equal(nombreRemedio(p('b', 'TIJERAS', 6, { descripcion: 'Tijeras de poda profesional' })), 'Tijeras de poda profesional');
  assert.equal(nombreRemedio(maceta('c', 17, 6, { nombre: 'BARRO M', descripcion: 'x' })), 'Barro M'); assert.equal(nombreRemedio(p('d', 'PERLITA', 4)), 'Perlita');
});
