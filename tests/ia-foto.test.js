import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { funcionConFoto, MENSAJES } from '../api/_lib/ia-foto.js';
import { avisarFotos, escalonFotos } from '../api/_lib/gasto.js';
import { crearHandler, buildHtml } from '../api/send-presupuesto.js';
import { separarNecesita } from '../src/lib/remedios.js';
import { ADMIN_EMAILS } from '../src/lib/admin.js';

Object.assign(process.env, { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_KEY: 'x', ANTHROPIC_API_KEY: 'x', RESEND_API_KEY: 'x' });
const USUARIOS = {
  cliente: { id: 'u1', email: 'cliente@ejemplo.com', email_confirmed_at: '2026-01-01' },
  equipo: { id: 'u2', email: ADMIN_EMAILS[0], email_confirmed_at: '2026-01-01' },
  equipoSinConfirmar: { id: 'u3', email: ADMIN_EMAILS[0], email_confirmed_at: null },
};

/** Supabase de mentira. El reparto y los topes se prueban en la base de datos; aquí, que el servidor obedezca. */
function base(saldo = {}) {
  const llamadas = [];
  return {
    llamadas, saldo: { motivo: 'ok', grupo: 'navarra', periodo: 'mes', maximo: 5, quedan: 4, lado: 2000, dia: '2026-12-26', ...saldo },
    auth: { getUser: async (t) => (USUARIOS[t] ? { data: { user: USUARIOS[t] } } : { data: { user: null }, error: { message: 'token' } }) },
    async rpc(f, a) { llamadas.push([f, a]); return f === 'pedir_foto_ia' ? { data: a.equipo ? { ...this.saldo, motivo: 'ok', grupo: 'equipo' } : this.saldo } : { data: { gasto: 1, tope: 30 } }; },
    cierre() { return llamadas.find(([f]) => f === 'cerrar_foto_ia')?.[1]; },
  };
}
const respuesta = () => { const r = { status(c) { r.codigo = c; return r; }, json(b) { r.cuerpo = b; return r; } }; return r; };
const FOTO = Buffer.from('una foto').toString('base64');
async function llamar(db, { token, foto = FOTO, tipo, ia = async () => ({ texto: 'Es un potos.', coste: 0.016 }), avisar = async () => {} } = {}) {
  const res = respuesta();
  await funcionConFoto({ funcion: 'diagnostico', system: 's', pregunta: 'p', error: 'ERROR', db: () => db, ia, avisar })(
    { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: { imageBase64: foto, mimeType: tipo } }, res);
  return res;
}
const callar = async (f) => { const e = console.error; console.error = () => {}; try { return await f(); } finally { console.error = e; } };

test('sin sesión no se llama a la IA ni se cuenta', async () => {
  let ia = 0; const db = base();
  for (const token of [undefined, 'inventado']) {
    const r = await llamar(db, { token, ia: async () => { ia++; return 'x'; } });
    assert.equal(r.codigo, 401); assert.equal(r.cuerpo.error, MENSAJES.sesion);
  }
  assert.equal(ia, 0); assert.equal(db.llamadas.length, 0);
});

test('con sesión responde y apunta lo que ha costado de verdad', async () => {
  const db = base(); let avisado; const r = await llamar(db, { token: 'cliente', avisar: async (_, g) => { avisado = g; } });
  assert.equal(r.codigo, 200); assert.equal(r.cuerpo.result, 'Es un potos.');
  assert.deepEqual(db.llamadas[0], ['pedir_foto_ia', { quien: 'u1', que: 'diagnostico', equipo: false }]);
  assert.deepEqual(db.cierre(), { quien: 'u1', que: 'diagnostico', cuando: '2026-12-26', costado: 0.016, valida: true }); assert.deepEqual(avisado, { gasto: 1, tope: 30 });
});

test('si no quedan fotos, no se gasta IA y se explica por qué', async () => {
  let ia = 0;
  for (const motivo of ['dia', 'mes', 'reservada', 'tienda', 'parada']) {
    const db = base({ motivo, quedan: 0 }); const r = await llamar(db, { token: 'cliente', ia: async () => { ia++; } });
    assert.equal(r.codigo, 429); assert.equal(r.cuerpo.motivo, motivo); assert.ok(r.cuerpo.error.length > 20); assert.equal(db.llamadas.length, 1);
  }
  assert.equal(ia, 0);
});

test('el equipo entra como equipo; con el correo sin confirmar, no', async () => {
  const a = base({ motivo: 'mes' }); assert.equal((await llamar(a, { token: 'equipo' })).codigo, 200); assert.equal(a.llamadas[0][1].equipo, true);
  const b = base({ motivo: 'mes' }); assert.equal((await llamar(b, { token: 'equipoSinConfirmar' })).codigo, 429); assert.equal(b.llamadas[0][1].equipo, false);
});

test('si la IA falla, la foto no se descuenta y el cliente ve un mensaje claro', async () => {
  for (const [coste, espera] of [[0, 0], [0.029, 0.029], [undefined, null]]) { // rechazada, gastada sin respuesta, cortada a medias
    const db = base(); const r = await callar(() => llamar(db, { token: 'cliente', ia: async () => { throw Object.assign(new Error('Claude 529: overloaded, clave x'), { coste }); } }));
    assert.equal(r.codigo, 502); assert.deepEqual(r.cuerpo, { error: 'ERROR' }); assert.equal(db.cierre().valida, false); assert.equal(db.cierre().costado, espera);
  }
});

test('cerca del tope, la foto se manda más pequeña', async () => {
  const grande = (await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#4F8059' } }).jpeg().toBuffer()).toString('base64'); let visto;
  await llamar(base({ lado: 1200 }), { token: 'cliente', foto: grande, ia: async ({ foto }) => { visto = await sharp(Buffer.from(foto, 'base64')).metadata(); return { texto: 'x', coste: 0.01 }; } });
  assert.deepEqual([visto.width, visto.height], [1200, 900]);
  const db = base({ lado: 1200 }); assert.equal((await callar(() => llamar(db, { token: 'cliente' }))).codigo, 502); assert.equal(db.cierre().costado, 0); // no era una foto
});

test('si no se puede contar, no se deja pasar', async () => {
  const db = { ...base(), rpc: async () => ({ error: { message: 'no existe la función' } }) };
  assert.equal((await callar(() => llamar(db, { token: 'cliente' }))).codigo, 502);
});

test('un email por escalón de gasto, una vez al mes', async () => {
  let avisos = []; const emails = []; const hoy = new Date('2027-05-10T10:00:00Z');
  const db = { from: () => ({ select: () => ({ single: async () => ({ data: { avisos } }) }), update: (c) => ({ eq: () => ({ eq: (_, antes) => ({ select: async () => { assert.equal(antes, `{${avisos.map((x) => `"${x}"`).join(',')}}`); avisos = c.avisos; return { data: [{ id: true }] }; } }) }) }) }) };
  const pasar = (gasto) => avisarFotos(db, { gasto, tope: 30 }, { mandar: async (e) => emails.push(e.asunto), hoy });
  assert.deepEqual([await pasar(10), await pasar(15), await pasar(16), await pasar(24), await pasar(31), await pasar(45), await pasar(46)], [null, 50, null, 80, 100, 150, null]);
  assert.equal(emails.length, 4); assert.match(emails[3], /paradas/); assert.equal(escalonFotos({ gasto: 5, tope: 0 }), undefined);
});

test('solo acepta fotos', async () => {
  for (const x of [{ foto: '' }, { foto: 'no es base64!' }, { foto: 'A'.repeat(4_400_001) }, { tipo: 'text/html' }, { foto: { a: 1 } }]) {
    const db = base(); assert.equal((await llamar(db, { token: 'cliente', ...x })).codigo, 400); assert.equal(db.llamadas.length, 0);
  }
});

test('presupuestos por email: solo el equipo, con email y líneas', async () => {
  const enviados = []; const antes = globalThis.fetch;
  globalThis.fetch = async (u, o) => { enviados.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ id: 'e1' }) }; };
  try {
    const enviar = async (token, body) => { const res = respuesta(); await crearHandler({ db: () => base() })({ method: 'POST', headers: { authorization: `Bearer ${token}` }, body }, res); return res.codigo; };
    const bueno = { cliente_email: 'ana@ejemplo.com', items: [{ nombre: 'Rosa', cantidad: 3, precio_unit: 2, subtotal: 6 }], total: 6 };
    assert.equal(await enviar('cliente', bueno), 401); assert.equal(await enviar('inventado', bueno), 401); assert.equal(enviados.length, 0);
    assert.equal(await enviar('equipo', { ...bueno, cliente_email: 'a@b.com, c@d.com' }), 400); assert.equal(await enviar('equipo', { ...bueno, items: [] }), 400);
    assert.equal(await enviar('equipo', bueno), 200); assert.deepEqual(enviados[0].to, ['ana@ejemplo.com']);
  } finally { globalThis.fetch = antes; }
});

test('lo que escribe el cliente sale como texto en el email', () => {
  const html = buildHtml({ cliente_nombre: '<img src=x onerror=1>', notas: '<script>1</script>', items: [{ nombre: '<b>Rosa</b>', cantidad: '<i>', precio_unit: 1, subtotal: 1 }], total: 1 });
  assert.doesNotMatch(html, /<img src=x|<script>|<b>Rosa|<i>/); assert.match(html, /&lt;b&gt;Rosa/);
});

test('el diagnóstico devuelve aparte lo que necesita la planta', async () => {
  const res = respuesta();
  await funcionConFoto({ funcion: 'diagnostico', system: 's', pregunta: 'p', error: 'E', leer: separarNecesita, db: () => base(), avisar: async () => {}, ia: async () => ({ texto: 'Tiene sed.\nNECESITA: riego', coste: 0.01 }) })(
    { method: 'POST', headers: { authorization: 'Bearer cliente' }, body: { imageBase64: FOTO } }, res);
  assert.deepEqual(res.cuerpo, { result: 'Tiene sed.', necesita: ['riego'] });
});
