import test from 'node:test';
import assert from 'node:assert/strict';
import { funcionConFoto, MENSAJES } from '../api/_lib/ia-foto.js';
import { crearHandler, buildHtml } from '../api/send-presupuesto.js';
import { ADMIN_EMAILS } from '../src/lib/admin.js';

Object.assign(process.env, { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_KEY: 'x', ANTHROPIC_API_KEY: 'x', RESEND_API_KEY: 'x' });
const USUARIOS = {
  cliente: { id: 'u1', email: 'cliente@ejemplo.com', email_confirmed_at: '2026-01-01' },
  equipo: { id: 'u2', email: ADMIN_EMAILS[0], email_confirmed_at: '2026-01-01' },
  equipoSinConfirmar: { id: 'u3', email: ADMIN_EMAILS[0], email_confirmed_at: null },
};

/** Supabase de mentira, con el mismo recuento que hace la base de datos. */
function base(usos = {}) {
  const llamadas = [];
  return {
    usos, llamadas,
    auth: { getUser: async (t) => (USUARIOS[t] ? { data: { user: USUARIOS[t] } } : { data: { user: null }, error: { message: 'token' } }) },
    rpc: async (f, a) => {
      llamadas.push([f, a]);
      if (f === 'devolver_uso_ia') { usos[a.quien] -= 1; return { error: null }; }
      if (a.maximo !== null && (usos[a.quien] || 0) >= a.maximo) return { data: 'cliente' };
      if (a.maximo_total !== null && Object.values(usos).reduce((x, y) => x + y, 0) >= a.maximo_total) return { data: 'tienda' };
      usos[a.quien] = (usos[a.quien] || 0) + 1;
      return { data: 'ok' };
    },
  };
}
const respuesta = () => { const r = { status(c) { r.codigo = c; return r; }, json(b) { r.cuerpo = b; return r; } }; return r; };
const FOTO = Buffer.from('una foto').toString('base64');
async function llamar(db, { token, foto = FOTO, tipo, ia = async () => 'Es un potos.' } = {}) {
  const res = respuesta();
  await funcionConFoto({ funcion: 'diagnostico', system: 's', pregunta: 'p', error: 'ERROR', db: () => db, ia })(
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

test('con sesión responde y cuenta una consulta', async () => {
  const db = base(); const r = await llamar(db, { token: 'cliente' });
  assert.equal(r.codigo, 200); assert.equal(r.cuerpo.result, 'Es un potos.'); assert.equal(db.usos.u1, 1);
});

test('al llegar al límite del día se avisa y no se gasta IA', async () => {
  let ia = 0; const db = base({ u1: 10 });
  const r = await llamar(db, { token: 'cliente', ia: async () => { ia++; return 'x'; } });
  assert.equal(r.codigo, 429); assert.equal(r.cuerpo.error, MENSAJES.cliente); assert.equal(ia, 0);
  assert.equal((await llamar(base({ otros: 200 }), { token: 'cliente' })).cuerpo.error, MENSAJES.tienda);
});

test('el equipo no tiene límite; con el correo sin confirmar, sí', async () => {
  assert.equal((await llamar(base({ u2: 50 }), { token: 'equipo' })).codigo, 200);
  assert.equal((await llamar(base({ u3: 50 }), { token: 'equipoSinConfirmar' })).codigo, 429);
});

test('si la IA falla, la consulta no gasta y el cliente ve un mensaje claro', async () => {
  const db = base(); const r = await callar(() => llamar(db, { token: 'cliente', ia: async () => { throw new Error('Claude 529: overloaded, clave x'); } }));
  assert.equal(r.codigo, 502); assert.deepEqual(r.cuerpo, { error: 'ERROR' }); assert.equal(db.usos.u1, 0);
});

test('si no se puede contar, no se deja pasar', async () => {
  const db = { ...base(), rpc: async () => ({ error: { message: 'no existe la función' } }) };
  assert.equal((await callar(() => llamar(db, { token: 'cliente' }))).codigo, 502);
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
