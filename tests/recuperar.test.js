import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoDe, loQuePide, proximo, responder, tareasDeHoy } from '../src/lib/cuidados.js';
import { SINTOMAS, planDe, problemaDe } from '../src/lib/sintomas.js';
import { nombreAlCambiar } from '../src/lib/nombres.js';
import { dibujosDe, otroMes, prepararHistorial, resumenRiego, semanasDe } from '../src/lib/historial.js';

const HOY = '2026-12-29'; const zona = { id: 'z', fuera: false, luz: 'media' };
const especie = { slug: 'alocasia', nombre: 'Alocasia', luz: ['media'], frio: 'interior', agua: 'media', mirar_invierno: 11, mirar_verano: 6 };
const planta = (mas = {}) => ({ id: 'p', nombre: 'Alocasia', especie: 'alocasia', zona_id: 'z', estado: 'bien', aplazado: {}, ritmo: 1, secas: 0, desde: '2026-12-25', ultima_mirada: '2026-12-25', ultimo_riego: '2026-12-25', ...mas });
const con = (hoy = HOY) => ({ especie, zona, hoy }); const tareas = (p, hoy = HOY) => tareasDeHoy({ plantas: [p], zonas: [zona], especies: [especie], hoy });
const dar = (p, que, datos = {}, hoy = HOY) => ({ ...p, ...responder(p, que, { ...con(hoy), ...datos }).cambios });
const op = (s, o) => SINTOMAS.find((x) => x.id === s).opciones.find((x) => x.id === o);

test('puntas quemadas: se pide lo recomendado, regar no basta, y al hacerlo deja de estar en naranja', () => {
  let p = dar(planta(), 'sintoma', { respuesta: 'puntas-otro', motivo: op('puntas', 'otro').causa });
  assert.equal(planDe(p).hacer.length, 2); assert.deepEqual(tareas(p).map((t) => t.tipo), ['cura']); assert.equal(loQuePide(p, con(), tareas(p)).texto, 'Haz lo que le recomendamos');
  p = dar(p, 'riego'); assert.equal(p.ultimo_riego, HOY); assert.deepEqual(tareas(p).map((t) => t.tipo), ['cura']);
  const r = responder(p, 'cura', con()); assert.deepEqual(r.hecho, { que: 'sintoma', respuesta: 'hecho' }); p = { ...p, ...r.cambios };
  assert.equal(estadoDe(p, con()).nivel, 'mejora'); assert.match(estadoDe(p, con()).motivo, /5 de enero/); assert.deepEqual(tareas(p), []); assert.equal(loQuePide(p, con(), []), null); assert.match(proximo(p, con()).texto, /Mirar la tierra/);
  assert.equal(tareas(p, '2027-01-05')[0].tipo, 'mirada'); // y a la semana, cómo sigue
  const bien = dar(p, 'mirada', { respuesta: 'bien' }, '2027-01-05'); assert.equal(bien.estado, 'bien'); assert.equal(bien.motivo, null); assert.deepEqual(bien.aplazado, {});
  const igual = dar(p, 'mirada', { respuesta: 'regular' }, '2027-01-05'); assert.equal(planDe(igual).sintoma, planDe(p).sintoma); assert.equal(tareas(igual, '2027-01-05')[0].tipo, 'cura');
});
test('si era sed, regarla ya es hacerlo; «todavía no» lo deja para dentro de dos días', () => {
  const sed = dar(planta(), 'sintoma', { motivo: 'Tiene sed' }); assert.equal(estadoDe(dar(sed, 'riego'), con()).nivel, 'mejora');
  const luego = dar(sed, 'luego', { motivo: 'pasos' }); assert.deepEqual(tareas(luego), []); assert.equal(loQuePide(luego, con(), []), null); assert.equal(tareas(luego, '2026-12-31')[0].tipo, 'cura');
});
test('una planta mala que ya se ha tratado también sale del naranja, pero no si hiela', () => {
  const p = dar({ ...planta(), estado: 'riesgo', motivo: 'Tiene sed' }, 'cura'); assert.equal(estadoDe(p, con()).nivel, 'mejora');
  assert.equal(estadoDe(p, { ...con(), cp: '31001', zona: { ...zona, fuera: true } }).nivel, 'riesgo');
});
test('regar dos veces el mismo día no se apunta dos veces ni cambia lo aprendido', () => {
  const p = dar(planta(), 'riego'); const r = responder(p, 'riego', con()); assert.equal(r.hecho, null); assert.deepEqual(r.cambios, { ultimo_riego: HOY });
});
test('cada causa tiene un texto distinto o el mismo plan, y todas se encuentran', () => {
  for (const s of SINTOMAS) for (const o of s.opciones) { assert.equal(problemaDe(`${s.id}-${o.id}`).causa, o.causa); assert.ok(planDe({ estado: 'vigilar', motivo: o.causa })); }
  const vistos = new Map(); for (const s of SINTOMAS) for (const o of s.opciones) { if (vistos.has(o.causa)) assert.deepEqual(vistos.get(o.causa), o.hacer, o.causa); vistos.set(o.causa, o.hacer); }
  assert.equal(planDe({ estado: 'vigilar', motivo: 'La viste regular' }), null); assert.equal(planDe(planta()), null);
});

const H = (id, dia, que, mas = {}) => ({ id, dia, que, respuesta: null, nota: null, customer_id: 'yo', created_at: `${dia}T14:0${id}:00Z`, ...mas });
test('historial: lo repetido el mismo día sale una vez, lo último arriba y desde cuándo está', () => {
  const l = prepararHistorial([H(1, HOY, 'sintoma', { respuesta: 'puntas-otro' }), H(2, HOY, 'sintoma', { respuesta: 'puntas-otro' }), H(3, HOY, 'riego'), H(4, HOY, 'riego'), H(5, HOY, 'riego', { customer_id: 'otra' }), H(6, HOY, 'foto', { nota: 'a' }), H(7, HOY, 'foto', { nota: 'b' }), H(8, HOY, 'sintoma', { respuesta: 'hecho' })], planta());
  assert.deepEqual(l.map((a) => a.que), ['hecho', 'foto', 'foto', 'riego', 'riego', 'sintoma', 'alta']); assert.equal(l.at(-1).texto, 'Apuntada en Mi Selva'); assert.ok(l[5].detalle);
  assert.deepEqual(dibujosDe(l, HOY), ['💧', '🩺']); assert.deepEqual(dibujosDe(l, '2026-12-28'), []); assert.match(l[0].hora, /^15:08$/);
});
test('calendario: semanas de lunes a domingo, cambio de año y resumen de riegos', () => {
  const d = semanasDe('2026-12'); assert.equal(d.length, 5); assert.deepEqual(d[0].slice(0, 2), [null, '2026-12-01']); assert.ok(d.every((s) => s.length === 7)); assert.equal(semanasDe('2027-02')[0][0], '2027-02-01'); assert.equal(semanasDe('2027-02').length, 4); assert.equal(semanasDe('2028-02').flat().filter(Boolean).length, 29);
  assert.equal(otroMes('2026-12', 1), '2027-01'); assert.equal(otroMes('2027-01', -1), '2026-12');
  const l = prepararHistorial([H(1, '2026-12-01', 'riego'), H(2, '2026-12-11', 'riego'), H(3, '2026-12-21', 'riego')], null); assert.deepEqual(resumenRiego(l, '2026-12'), { veces: 3, cada: 10, ultimo: '2026-12-21' }); assert.deepEqual(resumenRiego([], '2026-12'), { veces: 0, cada: null, ultimo: null });
});

test('era otra planta: cambia la especie y el ritmo, y se queda con sus riegos y su estado', () => {
  const p = { ...planta({ ritmo: 1.4, secas: 2, estado: 'vigilar', motivo: 'Tiene sed', aplazado: { tierra: '2027-01-20', cura: HOY, mirada: '2027-01-05' } }) };
  const r = responder(p, 'especie', { hoy: HOY, respuesta: { especie: 'strelitzia', nombre: 'Strelitzia' } }); assert.deepEqual(r.hecho, { que: 'sintoma', respuesta: 'especie-alocasia' });
  const q = { ...p, ...r.cambios }; assert.equal(q.especie, 'strelitzia'); assert.equal(q.ritmo, 1); assert.equal(q.ultimo_riego, p.ultimo_riego); assert.equal(q.estado, 'vigilar'); assert.deepEqual(q.aplazado, { cura: HOY, mirada: '2027-01-05' });
  assert.deepEqual(responder(p, 'especie', { hoy: HOY, respuesta: { agua: 'poca', nombre: 'X' } }).cambios.especie, null);
  const [a] = prepararHistorial([H(1, HOY, 'sintoma', { respuesta: 'especie-alocasia' })], null, [especie]); assert.equal(a.que, 'especie'); assert.equal(a.detalle, 'Antes: Alocasia');
});
test('al cambiar de especie el nombre la sigue, salvo que sea un mote', () => {
  const antes = { nombre: 'Alocasia', otros_nombres: ['malanga', 'oreja de elefante'] }; const de = (nombre, mas = []) => nombreAlCambiar([{ id: 'p', nombre }, ...mas], { id: 'p', nombre }, antes, 'Strelitzia');
  assert.equal(de('Alocasia'), 'Strelitzia'); assert.equal(de('Malanga'), 'Strelitzia'); assert.equal(de('Alocasia 2'), 'Strelitzia'); assert.equal(de('Alocasia del salón'), 'Strelitzia del salón'); assert.equal(de('Paca'), 'Paca'); assert.equal(de('Alocasiana'), 'Alocasiana');
  assert.equal(de('Alocasia', [{ id: 'q', nombre: 'Strelitzia' }]), 'Strelitzia 2'); assert.equal(nombreAlCambiar([], { id: 'p', nombre: 'La del salón' }, undefined, 'Strelitzia'), 'La del salón');
});
