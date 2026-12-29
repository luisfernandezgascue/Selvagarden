import test from 'node:test';
import assert from 'node:assert/strict';
import { crearAvisos } from '../api/avisos.js';
import { textoAviso } from '../src/lib/aviso-texto.js';
import { cuantasNecesitan, loQuePide } from '../src/lib/cuidados.js';

Object.assign(process.env, { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_KEY: 'x' });
const tarea = (tipo, nombre) => ({ tipo, planta: { id: nombre, nombre } });

test('el aviso dice lo que hay que hacer, junta las plantas y no insiste si no hay nada', () => {
  assert.deepEqual(textoAviso([tarea('tierra', 'Strelitzia')]), { titulo: 'Strelitzia te necesita hoy', cuerpo: 'Mira la tierra: Strelitzia.', n: 1, ir: 'selva' });
  const v = textoAviso([tarea('frio', 'Sábila'), tarea('tierra', 'Caucho'), tarea('tierra', 'Malanga')]); assert.equal(v.titulo, 'Hoy, 3 plantas te necesitan'); assert.equal(v.cuerpo, 'Protege del frío: Sábila. Mira la tierra: Caucho y Malanga.');
  assert.match(textoAviso(['a', 'b', 'c', 'd', 'e'].map((n) => tarea('tierra', n))).cuerpo, /a, b y 3 más/); assert.deepEqual(textoAviso([tarea('tierra', 'Zamia'), tarea('mirada', 'Zamia')]), textoAviso([tarea('tierra', 'Zamia')]));
  assert.equal(textoAviso([]), null); assert.equal(textoAviso([tarea('sitio', 'Zamia')]), null);
});

const ESPECIE = { slug: 'monstera', nombre: 'Monstera', luz: ['media'], frio: 'interior', agua: 'media', mirar_invierno: 14, mirar_verano: 7 };
const planta = (id, x = {}) => ({ id, customer_id: `c${id[0]}`, casa_id: `k${id[0]}`, nombre: `Planta ${id}`, especie: 'monstera', zona_id: `z${id[0]}`, maceta: 'mediana', ritmo: 1, estado: 'bien', aplazado: {}, desde: '2026-12-01', ultimo_riego: '2026-12-01', ultima_mirada: '2026-12-20', compra: 'x', ...x });
/** Supabase de mentira: 1 tiene dos móviles y algo que hacer; 2 no tiene nada que hacer; 3 ya fue avisado; 4 solo tiene una planta sin sitio. */
function base() {
  const borrados = []; const claves = []; const reservas = [];
  const tablas = {
    especies: [ESPECIE], claves_servidor: claves,
    push_subscriptions: [['m1', 'c1'], ['m2', 'c1'], ['m3', 'c2'], ['m4', 'c3'], ['m5', 'c4']].map(([id, customer_id]) => ({ id, customer_id, endpoint: `https://web.push.apple.com/${id}`, p256dh: 'p', auth_key: 'a' })),
    customers: ['c1', 'c2', 'c3', 'c4'].map((id) => ({ id, codigo_postal: '31001' })), zonas_cliente: ['1', '2', '3'].map((n) => ({ id: `z${n}`, customer_id: `c${n}`, casa_id: `k${n}`, fuera: false, luz: 'media' })),
    casa_miembros: ['1', '2', '3', '4'].map((n) => ({ customer_id: `c${n}`, casa_id: `k${n}` })), casas: ['1', '2', '3', '4'].map((n) => ({ id: `k${n}`, codigo_postal: '31001' })),
    plantas_cliente: [planta('1a'), planta('1b'), planta('2a', { ultimo_riego: '2026-12-26' }), planta('3a'), planta('4a', { zona_id: null })],
  };
  return {
    borrados, claves, reservas, tablas,
    auth: { getUser: async (t) => (t === 'buena' ? { data: { user: { id: 'u1' } } } : { data: { user: null } }) },
    async rpc(f, a) { if (f === 'reservar_prueba') return { data: a.quien === 'u1' ? 'c1' : null }; reservas.push(a.cliente); return { data: a.cliente !== 'c3' }; },
    from(t) {
      let filas = tablas[t]; const q = { select: () => q, order: () => q, limit: () => q, is: () => q, range: (a, b) => { filas = filas.slice(a, b + 1); return q; }, in: (k, v) => { filas = filas.filter((x) => v.includes(x[k])); return q; }, eq: (k, v) => { filas = filas.filter((x) => x[k] === v); return q; },
        insert: async (x) => { filas.push(x); return {}; }, delete: () => ({ in: async (_, v) => { borrados.push(...v); return {}; } }), then: (si) => si({ data: filas }) };
      return q;
    },
  };
}
const respuesta = () => { const r = { status(c) { r.codigo = c; return r; }, json(b) { r.cuerpo = b; return r; } }; return r; };
async function llamar(db, pet, { hora = '2026-12-26T08:05:00Z', enviar } = {}) {
  const enviados = []; const res = respuesta(); const log = console.log; const err = console.error; console.log = () => {}; console.error = () => {};
  try { await crearAvisos({ db: () => db, ahora: () => new Date(hora), enviar: enviar || (async (m, t) => { enviados.push([m.id, t]); }) })({ headers: {}, ...pet }, res); } finally { console.log = log; console.error = err; }
  return { ...res, enviados };
}

test('la pasada diaria avisa solo a quien tiene algo que hacer, en todos sus móviles', async () => {
  const db = base(); const r = await llamar(db, { method: 'GET' });
  assert.equal(r.codigo, 200); assert.deepEqual(r.enviados.map(([id]) => id), ['m1', 'm2']); assert.equal(r.enviados[0][1].titulo, 'Hoy, 2 plantas te necesitan'); assert.deepEqual(db.reservas, ['c1', 'c3']);
  assert.deepEqual(r.cuerpo, { ok: true }); // no cuenta nada de nadie
  assert.equal(db.claves.length, 1); assert.ok(db.claves[0].publica.length > 80);
});

test('nadie recibe avisos de noche ni desde una versión de prueba, aunque se llame a la dirección', async () => {
  for (const hora of ['2026-12-26T07:30:00Z', '2026-12-26T21:00:00Z', '2027-07-10T06:59:00Z']) assert.equal((await llamar(base(), { method: 'GET' }, { hora })).enviados.length, 0);
  assert.equal((await llamar(base(), { method: 'GET' }, { hora: '2027-07-10T07:05:00Z' })).cuerpo.ok, true); // las 9:05 de verano
  process.env.VERCEL_ENV = 'preview'; try { assert.equal((await llamar(base(), { method: 'GET' })).enviados.length, 0); } finally { delete process.env.VERCEL_ENV; }
  process.env.CRON_SECRET = 'x'; try { assert.equal((await llamar(base(), { method: 'GET' })).codigo, 401); assert.equal((await llamar(base(), { method: 'GET', headers: { authorization: 'Bearer x' } })).codigo, 200); } finally { delete process.env.CRON_SECRET; }
});

test('un móvil que ya no existe se borra; un fallo pasajero no', async () => {
  const db = base(); await llamar(db, { method: 'GET' }, { enviar: async (m) => { throw Object.assign(new Error('x'), { statusCode: m.id === 'm1' ? 410 : 500 }); } });
  assert.deepEqual(db.borrados, ['m1']);
});

test('la clave y la prueba, solo con cuenta, y la privada no sale nunca', async () => {
  const db = base(); const pedir = (accion, token = 'buena') => llamar(db, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: { accion } });
  assert.equal((await pedir('clave', 'mala')).codigo, 401); assert.equal(db.claves.length, 0);
  const a = await pedir('clave'); const b = await pedir('clave'); assert.equal(a.cuerpo.clave, b.cuerpo.clave); assert.equal(db.claves.length, 1); assert.ok(!JSON.stringify(a.cuerpo).includes(db.claves[0].privada));
  const p = await pedir('prueba'); assert.equal(p.cuerpo.enviados, 2); assert.deepEqual(p.enviados.map(([id]) => id), ['m1', 'm2']); assert.equal((await pedir('otra')).codigo, 400);
});

test('naranja: solo la planta que pide algo, y siempre dice qué', () => {
  const ctx = { especie: ESPECIE, zona: { fuera: false, luz: 'media' }, hoy: '2026-12-26' }; const a = planta('1a'); const b = planta('1b', { ultimo_riego: '2026-12-25' }); const tareas = [{ tipo: 'tierra', planta: a }, { tipo: 'mirada', planta: a }];
  assert.deepEqual(loQuePide(a, ctx, tareas), { texto: 'Mira la tierra hoy', hoy: true }); assert.equal(loQuePide(b, ctx, tareas), null); assert.equal(cuantasNecesitan(tareas), 1);
  assert.deepEqual(loQuePide({ ...b, estado: 'vigilar', motivo: 'Le falta luz' }, ctx, tareas), { texto: 'Le falta luz', hoy: false }); assert.equal(loQuePide({ ...a, estado: 'riesgo', motivo: 'Puede ser un hongo' }, ctx, tareas).texto, 'Puede ser un hongo');
});

test('el aviso cuenta todas las plantas que piden algo hoy, igual que la app', async () => {
  const db = base(); const de = db.from; const cinco = ['1a', '1b', '1c', '1d', '1e'].map((id) => planta(id));
  db.from = (t) => { if (t !== 'plantas_cliente') return de(t); const q = { select: () => q, in: () => q, is: () => q, order: () => q, range: () => q, then: (si) => si({ data: cinco }) }; return q; };
  const { enviados } = await llamar(db, { method: 'GET' }); assert.equal(enviados[0][1].titulo, 'Hoy, 5 plantas te necesitan'); assert.equal(enviados[0][1].n, 5); assert.match(enviados[0][1].cuerpo, /Planta 1a, Planta 1b y 3 más/);
});

test('en una casa compartida, cada uno recibe lo que toca en toda la casa, y nada de otras casas', async () => {
  const db = base(); db.tablas.casa_miembros.find((m) => m.customer_id === 'c2').casa_id = 'k1'; // la persona 2 vive con la 1
  const { enviados } = await llamar(db, { method: 'GET' });
  assert.deepEqual(enviados.map(([id]) => id), ['m1', 'm2', 'm3']); assert.deepEqual(enviados[2][1], enviados[0][1]); assert.equal(enviados[2][1].n, 2);
  db.tablas.plantas_cliente.find((p) => p.id === '1a').ultimo_riego = '2026-12-26'; db.tablas.plantas_cliente.find((p) => p.id === '1b').ultimo_riego = '2026-12-26'; // la 1 las riega
  assert.equal((await llamar(db, { method: 'GET' })).enviados.length, 0); // y a la 2 ya no se le avisa
});

test('con más de mil plantas no se queda ninguna sin mirar', async () => {
  const db = base(); db.tablas.plantas_cliente = Array.from({ length: 2300 }, (_, i) => planta(`1-${i}`));
  assert.equal((await llamar(db, { method: 'GET' })).enviados[0][1].n, 2300);
});
