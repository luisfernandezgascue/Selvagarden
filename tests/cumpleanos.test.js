import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// La pantalla lee la clave de Vite, que en las pruebas no existe: se carga solo la parte sin conexión.
const codigo = readFileSync('src/lib/cumpleanos.js', 'utf8').replace(/import .*supabase.*\n/, 'const supabase = null;\n');
const { MOTIVOS, diasDelMes, diaYMes, textoCumpleanos } = await import(`data:text/javascript,${encodeURIComponent(codigo)}`);
const sql = readFileSync('supabase/migrations/20270101_cumpleanos.sql', 'utf8');

test('cumpleaños: cada mes ofrece sus días, con el 29 de febrero', () => {
  assert.deepEqual([1, 2, 4, 12, ''].map(diasDelMes), [31, 29, 30, 31, 31]); assert.equal(diaYMes('2027-04-03'), '3 de abril');
});

test('cumpleaños: la tarjeta dice lo que toca en cada momento', () => {
  assert.match(textoCumpleanos({ estado: 'sin_fecha' }).texto, /Solo pedimos el día y el mes/);
  const c = { dia: 14, mes: 3, desde: '2027-03-14', hasta: '2027-04-13', dado_el: '2027-03-20' };
  assert.match(textoCumpleanos({ ...c, estado: 'espera' }).texto, /14 de marzo.*30 días/);
  assert.match(textoCumpleanos({ ...c, estado: 'listo' }).texto, /13 de abril/);
  assert.match(textoCumpleanos({ ...c, estado: 'sin_compra' }).texto, /una compra, hasta el 13 de abril/);
  assert.match(textoCumpleanos({ ...c, estado: 'dado' }).texto, /20 de marzo/);
});

test('cumpleaños: cada respuesta de la base de datos tiene su explicación, y el plazo es el mismo', () => {
  const estados = [...sql.matchAll(/(?:RETURN|THEN|ELSE) '([a-z_]+)'/g)].map((m) => m[1]).filter((e) => !['ok', 'listo'].includes(e));
  assert.ok(estados.length >= 5); for (const e of estados) assert.ok(MOTIVOS[e], e);
  assert.match(sql, /hasta := desde \+ 30;/);
});

test('cumpleaños: el canon de cada nivel, y el cliente no lo ve', () => {
  assert.match(sql, /'babilonia' THEN 6 WHEN 'versailles' THEN 4\.5 WHEN 'alhambra' THEN 3 ELSE 2 END/);
  assert.doesNotMatch(sql.slice(sql.indexOf('FUNCTION public.estado_cumpleanos'), sql.indexOf('FUNCTION public.regalos_cumpleanos_hoy')), /tope/);
});

test('cumpleaños: no se guarda el año ni se abre la tabla a la app', () => {
  assert.doesNotMatch(sql, /nacimiento/i); assert.deepEqual([...sql.match(/CREATE TABLE public\.cumpleanos \(([^;]*)\);/)[1].matchAll(/^  ([a-z_]+) /gm)].map((m) => m[1]), ['customer_id', 'dia', 'mes', 'puesto_el']); assert.match(sql, /REVOKE ALL ON public\.cumpleanos, public\.regalos_cumpleanos FROM PUBLIC, anon, authenticated/);
  assert.doesNotMatch(sql, /GRANT[^;]*\bON public\.[^;]*TO (anon|authenticated)/);
});
