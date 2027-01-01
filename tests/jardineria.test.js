import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAMBIOS, CAUSAS, DIFERENCIAS, FALTAS, FASES, cobroDe, condicionesDe, descuentoDe, dineroPendiente, llegamosTarde, puedeCancelar, puedeReclamar, reservaDe, PASOS, TAREAS, pendienteDeCambio, calcularTiempo, desviacion, enMadrid, finDe, gastoPorMes, huecos, instante, minutosViaje, pideInicio, precioDe, puedeCambiar, pueblosDe, textoMinutos, zonaDe } from '../src/lib/jardineria.js';
import { correoParte, documentoDe, huellaDe } from '../api/_lib/jardineria.js';
import { crearServicios } from '../api/servicios.js';

const sql = readFileSync('supabase/migrations/20270102_jardineria.sql', 'utf8');
const A = { abre: 510, cierra: 1050, comida_ini: 840, comida_fin: 900, dias: [1, 2, 3, 4, 5], dias_lejos: [4], antelacion_h: 48, dias_vista: 20, hora: 43, salida_cerca: 30, salida_lejos: 65, visita_cerca: 49, visita_lejos: 69 };

test('jardinería: llegamos a 30 km en línea recta, y de 15 en adelante es zona de lejos', () => {
  assert.equal(zonaDe('31620', 'Gorraiz').zona, 'cerca'); assert.equal(zonaDe('31430', 'Aoiz / Agoitz').zona, 'lejos'); assert.equal(zonaDe('31500', 'Tudela'), null); assert.equal(zonaDe('31620', 'Tudela'), null);
  assert.ok(pueblosDe('31192').includes('Mutilva / Mutiloa')); assert.deepEqual(pueblosDe('28001'), []); assert.ok(minutosViaje(1) >= 10 && minutosViaje(30) <= 50);
});

test('jardinería: el tiempo sube con los metros, el seto y el descuido, y nunca baja de dos horas', () => {
  const t = (x) => calcularTiempo({ m2: 150, ...x }); const min = (x) => t(x).minutos;
  assert.equal(min({ m2: 20 }), 120); assert.equal(min({ seto: 15 }), 150); assert.ok(min({ m2: 300, seto: 30 }) > min({ m2: 300 })); assert.ok(min({ m2: 300, seto: 30, estado: 'descuidado' }) > min({ m2: 300, seto: 30 })); assert.ok(min({ m2: 300, seto: 30, altura: 'alto' }) > min({ m2: 300, seto: 30 }));
  for (const m2 of [1, 80, 333, 700]) assert.equal(calcularTiempo({ m2 }).minutos % 30, 0);
  assert.ok(t({ estado: 'abandonado' }).visita); assert.ok(t({ seto: 5, altura: 'escalera' }).visita); assert.ok(t({ m2: 9000 }).visita); assert.ok(!t({ altura: 'escalera' }).visita); // sin seto, la altura da igual
  assert.equal(textoMinutos(150), '2 h 30 min'); assert.equal(precioDe('servicio', 150, 'cerca', A), 138); assert.equal(precioDe('visita', 90, 'lejos', A), 69);
});

test('jardinería: la hora es la de Madrid, también en los cambios de hora', () => {
  for (const [dia, utc] of [['2027-03-27', '07:30'], ['2027-03-28', '06:30'], ['2027-10-30', '06:30'], ['2027-10-31', '07:30']]) { const i = instante(dia, 510); assert.equal(i.toISOString().slice(11, 16), utc); assert.deepEqual(enMadrid(i), { dia, min: 510 }); }
  assert.equal(finDe(780, 120, A), 960); assert.equal(finDe(510, 120, A), 630); assert.equal(finDe(900, 120, A), 1020);
});

test('jardinería: los huecos respetan antelación, festivos, comida, cierre y las citas de otros con su viaje', () => {
  const ahora = '2027-05-10T08:00:00Z'; const pedir = (x) => huecos({ minutos: 120, viaje: 20, zona: 'cerca', ajustes: A, jardineros: [{ id: 'a' }], ahora, ...x }); const r = pedir();
  assert.equal(r[0].dia, '2027-05-12'); assert.equal(r[0].horas[0].min, 600); assert.ok(r.every((d) => ![0, 6].includes(new Date(`${d.dia}T12:00Z`).getUTCDay())));
  assert.ok(r[1].horas.every((h) => finDe(h.min, 120, A) <= 1050 && !(h.min >= 840 && h.min < 900)));
  assert.ok(!pedir({ cerrados: ['2027-05-13'] }).some((d) => d.dia === '2027-05-13')); assert.ok(pedir({ zona: 'lejos' }).every((d) => new Date(`${d.dia}T12:00Z`).getUTCDay() === 4));
  const ocupados = [{ jardinero: 'a', desde: instante('2027-05-13', 580), hasta: instante('2027-05-13', 740) }]; const j = pedir({ ocupados }).find((d) => d.dia === '2027-05-13').horas.map((h) => h.min);
  assert.equal(j[0], 780); // acaba la otra a las 12:20 con su viaje; 20 minutos más para llegar: la primera, a las 13:00
  assert.equal(pedir({ ocupados, jardineros: [{ id: 'a' }, { id: 'b' }] }).find((d) => d.dia === '2027-05-13').horas[0].min, 510); // con otro jardinero libre, sí
});

test('jardinería: gasto por mes, cambios a tiempo, desistimiento y corrección del cálculo', () => {
  const s = (inicio, importe, estado = 'firmado') => ({ inicio, importe, estado });
  assert.deepEqual(gastoPorMes([s('2027-05-31T22:30:00Z', '49.00'), s('2027-06-10T08:00:00Z', 85.1), s('2027-05-10T08:00:00Z', 116), s('2027-05-11T08:00:00Z', 99, 'cancelado')]), [{ mes: '2027-06', total: 134.1, servicios: 2 }, { mes: '2027-05', total: 116, servicios: 1 }]);
  const ya = Date.parse('2027-05-10T08:00:00Z'); assert.ok(puedeCambiar({ estado: 'aceptado', inicio: '2027-05-11T08:00:00Z' }, ya)); assert.ok(!puedeCambiar({ estado: 'aceptado', inicio: '2027-05-11T07:59:00Z' }, ya)); assert.ok(!puedeCambiar({ estado: 'de_camino', inicio: '2027-06-11T07:59:00Z' }, ya));
  assert.ok(pideInicio('2027-05-20T08:00:00Z', ya)); assert.ok(!pideInicio('2027-05-24T08:00:00Z', ya));
  const h = (reales) => ({ calculado: 100, reales }); assert.equal(desviacion([h(120), h(120), h(120), h(120)]), null); assert.deepEqual(desviacion([h(110), h(120), h(115), h(900), h(112)]), { servicios: 5, factor: 1.15 }); // uno raro no mueve la cuenta
});

test('jardinería: el parte firmado lleva una huella que cambia si se toca algo, y el correo no deja pasar código', () => {
  const s = { numero: 7, tipo: 'servicio', condiciones: 'v', jardin: { direccion: 'Calle <b>1</b>', cp: '31620', pueblo: 'Gorraiz', m2: 150 }, empezado_el: '2027-05-13T06:30:00Z', terminado_el: '2027-05-13T09:10:00Z', hecho: ['Bordes'], resumen: '<script>', precio: '138.00', importe: '138.00' };
  const d = documentoDe(s, { nombre: 'Ana', numero_socio: 'SG-1' }, { nombre: 'Ana <i>', donde: 'x' }, new Date('2027-05-13T09:12:00Z')); assert.equal(d.parte, 'SJ-0007'); assert.equal(d.empezado, '8:30'); assert.equal(d.terminado, '11:10');
  const h = huellaDe(d, 'f'); assert.equal(h, huellaDe(structuredClone(d), 'f')); assert.notEqual(h, huellaDe({ ...d, importe: 1 }, 'f')); assert.notEqual(h, huellaDe(d, 'g'));
  const { html } = correoParte(d, h); assert.doesNotMatch(html, /<script>|<b>1<|Ana <i>/); assert.match(html, /cid:firma/); assert.match(html, /no es una factura/);
});

test('jardinería: los datos de los clientes solo los toca el servidor, y nace cerrada', () => {
  for (const t of ['jardineria_ajustes', 'jardineros', 'jardineros_ausencias', 'jardineria_cerrados', 'jardines', 'servicios_jardin', 'servicio_fotos']) assert.ok(sql.includes(`'${t}'`), t);
  assert.match(sql, /REVOKE ALL ON public\.%I FROM PUBLIC, anon, authenticated/); assert.doesNotMatch(sql, /TO (anon|authenticated)/); assert.match(sql, /abierto boolean NOT NULL DEFAULT false/); assert.match(sql, /EXCLUDE USING gist/);
  for (const [, a] of Object.values(CAMBIOS)) assert.ok(sql.includes(`'${a}'`), a); assert.ok(TAREAS.length && condicionesDe(49).some((c) => /fitosanitarios/.test(c)));
});

test('jardinería: sin cuenta no responde, y mientras esté cerrada un cliente no puede pedir nada', async () => {
  Object.assign(process.env, { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_KEY: 'x' });
  const tablas = { customers: [{ id: 'c1', es_admin: false }], jardineria_ajustes: [{ abierto: false }], jardineros: [{ id: 'j1', customer_id: null, activo: true }] };
  const db = { auth: { getUser: async (t) => ({ data: { user: t === 'buena' ? { id: 'u' } : null } }) }, from: (t) => { const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, then: (si) => si({ data: tablas[t] }) }; return q; } };
  const llamar = async (accion, token) => { const r = { status(c) { r.codigo = c; return r; }, json(b) { r.cuerpo = b; return r; } }; await crearServicios({ db: () => db })({ method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: { accion } }, r); return r; };
  assert.equal((await llamar('ver')).codigo, 401); assert.deepEqual((await llamar('ver', 'buena')).cuerpo, { abierto: false });
  for (const a of ['pedir', 'huecos', 'agenda', 'aceptar', 'firmar', 'config', 'config_guardar', 'jardinero_guardar', 'foto_pedir', 'distinto', 'decidir', 'asignar', 'reclamar', 'resolver', 'reserva', 'abrir']) assert.equal((await llamar(a, 'buena')).codigo, 403, a);
});

test('jardinería: cada jardinero, con su horario y sus ausencias; lo que no tiene puesto es lo general', () => {
  const ahora = '2027-05-10T08:00:00Z'; const de = (...jardineros) => huecos({ minutos: 120, viaje: 20, zona: 'cerca', ajustes: A, jardineros, ahora }); const mins = (r, dia) => r.find((d) => d.dia === dia)?.horas.map((h) => h.min) || [];
  const sabados = { id: 's', dias: [6], abre: 540, cierra: 780 }; assert.deepEqual(de(sabados).map((d) => d.dia), ['2027-05-15', '2027-05-22', '2027-05-29']); assert.deepEqual(mins(de(sabados), '2027-05-15'), [540, 570, 600, 630, 660]);
  assert.equal(mins(de({ id: 'g' }, sabados), '2027-05-13')[0], 510); assert.equal(mins(de({ id: 'g' }, sabados), '2027-05-15')[0], 540); // se juntan sin mezclarse: el sábado manda el horario del sábado
  const fuera = { id: 'g', ausencias: [{ desde: '2027-05-13', hasta: '2027-05-14' }] }; assert.deepEqual(mins(de(fuera), '2027-05-13'), []); assert.deepEqual(mins(de(fuera), '2027-05-14'), []); assert.ok(mins(de(fuera), '2027-05-17').length); assert.ok(mins(de(fuera, { id: 'h' }), '2027-05-13').length);
  assert.deepEqual(de(), []);
});

test('jardinería: no se empieza sin llegar, las fotos van en su momento y un cambio pendiente se reconoce', () => {
  assert.deepEqual(CAMBIOS.empezar[0], ['en_casa']); assert.ok(PASOS.indexOf('en_casa') === PASOS.indexOf('de_camino') + 1); assert.deepEqual(FASES, { antes: ['en_casa'], distinto: ['en_casa'], despues: ['en_marcha'] }); assert.ok(DIFERENCIAS.includes('Otra cosa'));
  assert.ok(pendienteDeCambio({ cambio: { decision: null } })); assert.ok(!pendienteDeCambio({ cambio: { decision: 'acepta' } })); assert.ok(!pendienteDeCambio({ cambio: null })); assert.ok(!pendienteDeCambio({}));
  for (const fase of Object.keys(FASES)) assert.ok(sql.includes(`'${fase}'`), fase); assert.match(sql, /'servicios', 'servicios', false, 2097152/); // carpeta privada
});

test('jardinería: la reserva se cobra si el cliente falla con el viaje hecho, y nunca si fallamos nosotros', () => {
  const ini = '2027-05-20T08:00:00Z'; const a = (min) => Date.parse(ini) + min * 60000; const s = (x) => ({ estado: 'en_casa', inicio: ini, pedido_el: '2027-05-01T08:00:00Z', llegado_el: new Date(a(5)).toISOString(), reserva: '49.00', ...x });
  assert.equal(reservaDe('cerca', A, 116), 49); assert.equal(reservaDe('lejos', A, 50), 50); assert.equal(cobroDe(s(), 'cliente', a(10)), 49); assert.equal(cobroDe(s(), 'ausente', a(25)), 49); for (const c of ['tiempo', 'nosotros', 'tarde', 'x']) assert.equal(cobroDe(s(), c, a(10)), 0, c);
  const tarde = s({ llegado_el: new Date(a(31)).toISOString() }); assert.ok(llegamosTarde(tarde)); assert.ok(!llegamosTarde(s({ llegado_el: new Date(a(30)).toISOString() }))); assert.equal(cobroDe(tarde, 'cliente', a(40)), 0);
  const sin = s({ estado: 'aceptado', llegado_el: null }); assert.equal(cobroDe(sin, 'cliente', a(-25 * 60)), 0); assert.equal(cobroDe(sin, 'cliente', a(-60)), 49); assert.equal(cobroDe({ ...sin, pedido_el: '2027-05-10T08:00:00Z' }, 'cliente', a(-60)), 0); // dentro de los 14 días y sin salir: la ley no deja cobrar
  assert.ok(!puedeCancelar(sin, a(-60))); assert.ok(puedeCancelar(sin, a(31))); assert.equal(cobroDe(s({ estado: 'solicitado' }), 'cliente', a(-60)), 0);
});

test('jardinería: la visita se descuenta una vez, en el mismo sitio y a tiempo; y el dinero pendiente se ve', () => {
  const ya = Date.parse('2027-06-01T08:00:00Z'); const j = { cp: '31620', pueblo: 'Gorraiz', direccion: 'Calle Inventada 1' }; const v = { id: 'v', jardin: { ...j, direccion: ' calle inventada 1 ' }, importe: '49.00', firmado_el: '2027-05-20T08:00:00Z' };
  assert.deepEqual(descuentoDe('servicio', j, [v], ya), { id: 'v', importe: 49 }); assert.equal(descuentoDe('visita', j, [v], ya), null); assert.equal(descuentoDe('servicio', { ...j, direccion: 'Otra 2' }, [v], ya), null); assert.equal(descuentoDe('servicio', j, [{ ...v, firmado_el: '2027-02-20T08:00:00Z' }], ya), null); assert.match(sql, /UNIQUE INDEX servicios_jardin_visita_key/);
  const c = (x) => ({ estado: 'cancelado', reserva: 49, retenido: 49, reserva_estado: 'pendiente', cerrado_el: '2027-05-31T08:00:00Z', ...x }); assert.deepEqual(dineroPendiente(c()), { que: 'cobrar', importe: 49 }); assert.equal(dineroPendiente(c({ reserva_estado: 'pagada' })), null); assert.deepEqual(dineroPendiente(c({ retenido: 0, reserva_estado: 'pagada' })), { que: 'devolver', importe: 49 }); assert.equal(dineroPendiente(c({ reclamacion: { resuelta_el: null } })), null);
  assert.deepEqual(dineroPendiente({ estado: 'firmado', tipo: 'visita', reserva_estado: 'pendiente', importe: '49.00' }), { que: 'cobrar', importe: 49 }); assert.equal(dineroPendiente({ estado: 'firmado', tipo: 'servicio', reserva_estado: 'pendiente', importe: 120 }), null);
  assert.ok(puedeReclamar(c(), ya)); assert.ok(!puedeReclamar(c({ retenido: 0 }), ya)); assert.ok(!puedeReclamar(c({ reclamacion: {} }), ya)); assert.ok(!puedeReclamar(c({ cerrado_el: '2027-04-01T08:00:00Z' }), ya));
  const t = condicionesDe(49).join(' '); for (const x of ['49', '24 horas', '15 minutos', '14 días', '90 días']) assert.ok(t.includes(x), x); assert.ok(Object.keys(FALTAS).length >= 6 && Object.keys(CAUSAS).length === 4);
});
