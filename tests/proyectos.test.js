import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONDICIONES_PRESUPUESTO, ESTADOS_PRESUPUESTO, ESTADOS_PROYECTO, caducado, paraCliente, rentabilidad, totales } from '../src/lib/proyectos.js';
import { correoPresupuesto } from '../api/_lib/proyectos.js';

const sql = readFileSync('supabase/migrations/20270103_proyectos.sql', 'utf8');
const L = (tipo, cantidad, precio, iva, unidad = 'h') => ({ tipo, texto: tipo, cantidad, unidad, precio, iva });

test('presupuesto: el IVA va por tipos, sin perder céntimos, y la visita se resta del total', () => {
  const t = totales([L('mano_obra', 10, 35, 21), L('material', 20, 4.95, 10, 'ud')], 49); assert.deepEqual([t.base, t.iva, t.total, t.descuento, t.pagar], [449, 83.4, 532.4, 49, 483.4]); assert.deepEqual(t.ivas.map((x) => x.tipo), [21, 10]);
  const u = totales([L('material', 3, 0.35, 21), L('material', 1, 1.005, 21), L('material', 0.1, 0.2, 21)]); assert.equal(u.base, 2.08); assert.equal(u.total, Math.round((u.base + u.iva) * 100) / 100); assert.equal(totales([L('otro', 1, 10, 21)], 49).pagar, 0); assert.equal(totales([]).total, 0);
});

test('rentabilidad: ni la visita ni lo presupuestado cuentan dos veces, y avisa si faltan costes', () => {
  const presupuestos = [{ estado: 'aceptado', base: 449, descuento: 49, lineas: [L('mano_obra', 10, 35, 21)] }, { estado: 'anulado', base: 900, lineas: [] }]; const servicios = [{ estado: 'firmado', importe: 49 }, { estado: 'firmado', importe: 0, presupuesto_id: 'x' }, { estado: 'cancelado', retenido: 0 }, { estado: 'aceptado', importe: null }];
  const r = rentabilidad({ presupuestos, servicios, costes: [{ tipo: 'horas', cantidad: 7.66, coste: 20 }, { tipo: 'material', cantidad: 4, coste: 6.5 }] }); assert.deepEqual([r.ingresos, r.horas, r.material, r.margen, r.pct, r.previstas, r.incompleta], [449, 153.2, 26, 269.8, 60, 10, false]);
  assert.equal(rentabilidad({ costes: [{ tipo: 'material', cantidad: 1, coste: null }] }).incompleta, true); assert.equal(rentabilidad({}).pct, null);
});

test('presupuesto: el cliente nunca ve costes, y el correo no deja pasar código', () => {
  assert.ok(!('coste' in paraCliente({ ...L('material', 1, 2, 21), coste: 1 }))); assert.ok(caducado({ estado: 'enviado', vence: '2027-05-01' }, '2027-05-02')); assert.ok(!caducado({ estado: 'enviado', vence: '2027-05-02' }, '2027-05-02')); assert.ok(!caducado({ estado: 'aceptado', vence: '2027-05-01' }, '2027-06-02'));
  const t = totales([L('otro', 1, 10, 21)]); const { html } = correoPresupuesto({ numero: 'P-1', nombre: '<b>x</b>', vence: '2027-05-02', lineas: [{ ...L('otro', 1, 10, 21), texto: '<script>' }], nota: '<i>', ...t }, { nombre: 'Ana' }); assert.doesNotMatch(html, /<script>|<b>x<|<i>/); assert.match(html, /12,10/); assert.ok(CONDICIONES_PRESUPUESTO.some((c) => /14 días/.test(c)));
});

test('proyectos: todo pasa por el servidor, y lo enviado no se cambia', () => {
  for (const t of ['proyectos', 'presupuestos', 'proyecto_facturas', 'proyecto_costes']) assert.ok(sql.includes(`'${t}'`), t); assert.match(sql, /REVOKE ALL ON public\.%I FROM PUBLIC, anon, authenticated/); assert.match(sql, /Un presupuesto enviado no se puede cambiar/); assert.match(sql, /'proyectos', 'proyectos', false/);
  for (const e of [...Object.keys(ESTADOS_PROYECTO), ...Object.keys(ESTADOS_PRESUPUESTO)]) assert.ok(sql.includes(`'${e}'`), e);
});
