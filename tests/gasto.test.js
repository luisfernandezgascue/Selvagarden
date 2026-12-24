import test from 'node:test';
import assert from 'node:assert/strict';
import { coste, avisoPendiente, avisoDelMes, textoAviso, anioDe } from '../api/_lib/gasto.js';

test('el coste sale de lo consumido, y si no se sabe se cuenta por lo alto', () => {
  assert.equal(coste('microsoft/mai-image-2.7-flash', { input_tokens: 1602, output_tokens: 1435 }), 0.017154);
  assert.equal(coste('claude-sonnet-5-6', { input_tokens: 5000, output_tokens: 3000 }), 0.04);
  assert.equal(coste('otro/modelo', { input_tokens: 1, output_tokens: 1 }), 0.07); assert.equal(coste('claude-sonnet-5-6', undefined), 0.07);
});

test('un aviso por tramo y año, y si se salta alguno solo llega el más alto', () => {
  const g = (c) => ({ anio: 2027, tope: 300, coste: c });
  assert.equal(avisoPendiente(g(149), []), undefined); assert.equal(avisoPendiente(g(150), []), 50); assert.equal(avisoPendiente(g(200), ['2027-50']), undefined);
  assert.equal(avisoPendiente(g(250), []), 80); assert.equal(avisoPendiente(g(250), ['2027-80']), undefined, 'ya no se manda el del 50'); assert.equal(avisoPendiente(g(310), ['2027-50', '2027-80']), 100);
  assert.equal(avisoPendiente(g(160), ['2026-50', '2026-100']), 50, 'cada año empieza de cero');
});

test('el aviso dice gasto, diseños y cuántos compraron', () => {
  const t = textoAviso({ anio: 2027, tope: 300, coste: 151.5, disenos: 1700, clientes: 1200, imagenes: 4000, compradores: 30, ventas: 4500 }, 50);
  assert.match(t.asunto, /50 %/); assert.match(t.texto, /151,50 \$ de 300 \$/); assert.match(t.texto, /30 clientes \(2,5 %\)/); assert.doesNotMatch(t.texto, /undefined|NaN/);
  assert.equal(anioDe(new Date('2026-12-31T23:30:00Z')), 2027, 'cuenta el año de Madrid');
});

test('aviso del mes: al pasar de la cantidad, una vez, y otra si se cambia', () => {
  const g = { anio: 2027, tope: 300, coste: 120, disenos: 1, clientes: 10, compradores: 1, ventas: 50, meses: [{ mes: 3, disenos: 900, imagenes: 2000, coste: 80.5 }] }; const marzo = new Date('2027-03-15T10:00:00Z');
  const a = avisoDelMes(g, 80, [], marzo); assert.equal(a.clave, '2027-mes3-80'); assert.match(a.asunto, /marzo ya has pasado de 80 \$/); assert.match(a.texto, /80,50 \$/); assert.doesNotMatch(a.texto, /undefined|NaN/);
  assert.equal(avisoDelMes(g, 80, ['2027-mes3-80'], marzo), null); assert.equal(avisoDelMes(g, 81, [], marzo), null); assert.equal(avisoDelMes(g, 0, [], marzo), null, 'a cero, sin aviso');
  assert.equal(avisoDelMes(g, 80, [], new Date('2027-04-02T10:00:00Z')), null, 'mes nuevo'); assert.ok(avisoDelMes(g, 50, ['2027-mes3-80'], marzo));
});
