import test from 'node:test';
import assert from 'node:assert/strict';
import { conSitio, ideasDeNombre, iguales, nombreComun, nombreLibre, sinDistinguir, sinMote, sinRepetir } from '../src/lib/nombres.js';
import { textoAviso } from '../src/lib/aviso-texto.js';

const POTOS = { slug: 'potos', nombre: 'Potos', otros_nombres: ['pothos', 'poto'] };
const p = (id, nombre, especie = 'potos') => ({ id, nombre, especie });

test('dos plantas nunca nacen con el mismo nombre', () => {
  const casa = [p('1', 'Potos'), p('2', 'potos 2'), p('3', 'Sábila', 'aloe')];
  assert.equal(nombreLibre(casa, 'Potos'), 'Potos 3'); assert.equal(nombreLibre(casa, 'Monstera'), 'Monstera'); assert.equal(nombreLibre(casa, 'Potos', '1'), 'Potos'); assert.equal(nombreLibre(casa, 'sabila'), 'sabila 2');
  const largo = 'x'.repeat(80); assert.ok(nombreLibre([p('1', largo)], largo).length <= 80);
});

test('las ideas dicen dónde está y nunca están cogidas', () => {
  assert.equal(conSitio('Potos', 'Salón'), 'Potos del salón'); assert.equal(conSitio('Potos', 'Terraza 2'), 'Potos de la terraza 2'); assert.equal(conSitio('Potos', 'Casa de Ana'), 'Potos, Casa de Ana'); assert.equal(conSitio('Potos', null), null);
  const casa = [p('1', 'Potos'), p('2', 'Potos 2'), p('3', 'Potos del salón')];
  assert.deepEqual(ideasDeNombre(casa, casa[1], POTOS, 'Cocina'), ['Potos de la cocina', 'Potos 2']); assert.deepEqual(ideasDeNombre(casa, casa[1], POTOS, 'Salón'), ['Potos 2']);
});

test('sabe cuáles son iguales y cuáles no tienen todavía nombre propio', () => {
  const casa = [p('1', 'Paca'), p('2', 'Potos'), p('3', 'Aloe', 'aloe'), p('4', 'La rara', null), p('5', 'la rara', null)];
  assert.deepEqual(iguales(casa, casa[0]).map((x) => x.id), ['2']); assert.deepEqual(iguales(casa, casa[3]).map((x) => x.id), ['5']); assert.deepEqual(iguales(casa, casa[2]), []); assert.deepEqual(iguales(casa, undefined), []);
  assert.equal(nombreComun(casa[0], POTOS), 'Potos'); assert.equal(nombreComun(p('9', 'Pothos'), POTOS), 'Pothos');
  assert.equal(sinMote(p('1', 'Potos 2'), POTOS), true); assert.equal(sinMote(p('1', 'Paca'), POTOS), false); assert.equal(sinMote(p('1', 'Potos del salón'), POTOS), false);
  assert.equal(sinDistinguir(casa).id, '5'); assert.equal(sinDistinguir(casa.slice(0, 4)), null);
});

test('el aviso no repite el mismo nombre', () => {
  assert.deepEqual(sinRepetir(['Potos', 'Aloe', 'Potos']), ['Potos (2)', 'Aloe']);
  assert.equal(textoAviso([{ tipo: 'tierra', planta: p('1', 'Potos') }, { tipo: 'tierra', planta: p('2', 'Potos') }]).cuerpo, 'Mira la tierra: Potos (2).');
});
