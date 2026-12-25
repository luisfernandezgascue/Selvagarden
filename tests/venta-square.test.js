import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { firmaValida, registrarCobro } from '../api/_lib/venta-square.js';
import handler from '../api/pos-webhook.js';

const aviso = (p = {}) => ({ type: 'payment.updated', data: { object: { payment: { id: 'PAGO1', status: 'COMPLETED', total_money: { amount: 1350 }, order_id: 'T1', created_at: '2026-12-25T10:00:00Z', ...p } } } });
const TICKET = { order: { line_items: [
  { catalog_object_id: 'V1', name: 'ROSA', quantity: '3', base_price_money: { amount: 300 }, total_money: { amount: 850 } },
  { name: 'Algo sin código', quantity: '1', base_price_money: { amount: 500 }, total_money: { amount: 500 } },
] } };

function mundo({ square = {}, respuesta = { nuevo: true, pedido: 'o1', puntos: 0 }, guardados = new Set() } = {}) {
  const m = { rpc: [], sq: [], guardados };
  m.supabase = {
    from: (tabla) => ({ select: () => ({
      eq: (_, v) => ({ maybeSingle: async () => ({ data: tabla === 'ordenes' && guardados.has(v) ? { id: 'o1' } : null, error: null }) }),
      in: async (_, codigos) => ({ data: codigos.map((sku) => ({ id: `prod-${sku}`, sku })) }),
    }) }),
    rpc: async (f, a) => { m.rpc.push([f, a]); if (respuesta.error) return respuesta; guardados.add(a.pago); return { data: respuesta, error: null }; },
  };
  m.sq = async (metodo, ruta, cuerpo) => {
    m.llamadas = [...(m.llamadas || []), [metodo, ruta, cuerpo]];
    if (square.falla) throw new Error('Square 503');
    if (ruta.startsWith('/orders/')) return TICKET;
    if (ruta === '/catalog/batch-retrieve') return { objects: [{ id: 'V1', item_variation_data: { sku: '1-FL-1' } }] };
    return {};
  };
  return m;
}
const callar = async (f) => { const e = console.error; console.error = () => {}; try { return await f(); } finally { console.error = e; } };

test('la firma se comprueba sobre el contenido original', () => {
  const clave = 'k'; const url = 'https://selva.test/api/pos-webhook'; const contenido = '{"a": 1.0,  "b":"ñ"}';
  const firma = crypto.createHmac('sha256', clave).update(url + contenido).digest('base64');
  assert.equal(firmaValida({ contenido, firma, url, clave }), true);
  assert.equal(firmaValida({ contenido: JSON.stringify(JSON.parse(contenido)), firma, url, clave }), false, 'reescribir el contenido la rompe');
  assert.equal(firmaValida({ contenido, firma, url, clave: '' }), false, 'sin clave no se acepta nada');
  assert.equal(firmaValida({ contenido, firma: undefined, url, clave }), false); assert.equal(firmaValida({ contenido, firma: 'x', url, clave }), false);
});

test('venta sin cliente: se guarda con sus líneas y nuestro código', async () => {
  const m = mundo(); const r = await registrarCobro({ aviso: aviso(), ...m });
  assert.equal(r.nuevo, true); const [f, a] = m.rpc[0];
  assert.equal(f, 'registrar_venta_square'); assert.equal(a.pago, 'PAGO1'); assert.equal(a.cliente_square, null); assert.equal(a.importe, 13.5); assert.equal(a.cuando, '2026-12-25T10:00:00Z');
  assert.deepEqual(a.lineas[0], { product_id: 'prod-1-FL-1', sku: '1-FL-1', nombre: 'ROSA', cantidad: 3, precio_unit: 3, precio_final: 2.83 });
  assert.deepEqual(a.lineas[1], { product_id: null, sku: null, nombre: 'Algo sin código', cantidad: 1, precio_unit: 5, precio_final: 5 });
  assert.ok(!m.llamadas.some(([metodo]) => metodo === 'PUT'), 'sin cliente no se toca ninguna ficha');
});

test('el mismo cobro avisado tres veces entra una sola vez', async () => {
  const m = mundo(); for (let i = 0; i < 3; i++) await registrarCobro({ aviso: aviso(), ...m });
  assert.equal(m.rpc.length, 1);
});

test('con cliente, actualiza su nivel en la caja; si la base de datos dice que ya estaba, no', async () => {
  const m = mundo({ respuesta: { nuevo: true, pedido: 'o1', puntos: 10, nivel: 'alhambra', socio: 'SG-1' } }); await registrarCobro({ aviso: aviso({ customer_id: 'C1' }), ...m });
  assert.deepEqual(m.llamadas.at(-1), ['PUT', '/customers/C1', { note: 'ALHAMBRA · 5% descuento · SG-1' }]);
  const n = mundo({ respuesta: { nuevo: false } }); await registrarCobro({ aviso: aviso({ customer_id: 'C1' }), ...n });
  assert.ok(!n.llamadas.some(([metodo]) => metodo === 'PUT'));
});

test('si Square no da el ticket, la venta se guarda igual con el total', async () => {
  const m = mundo({ square: { falla: true } }); await callar(() => registrarCobro({ aviso: aviso({ receipt_number: 'AB12' }), ...m }));
  assert.deepEqual(m.rpc[0][1].lineas, [{ product_id: null, nombre: 'Venta en tienda AB12', cantidad: 1, precio_unit: 13.5, precio_final: 13.5 }]);
});

test('si la base de datos falla, da error para que Square lo reintente', async () => {
  await assert.rejects(registrarCobro({ aviso: aviso(), ...mundo({ respuesta: { error: { message: 'sin conexión' } } }) }), /guardar venta/);
});

test('cobros sin terminar, a cero u otros avisos: se ignoran', async () => {
  for (const a of [aviso({ status: 'APPROVED' }), aviso({ total_money: { amount: 0 } }), { type: 'customer.created' }, null]) {
    const m = mundo(); assert.ok((await registrarCobro({ aviso: a, ...m })).omitido); assert.equal(m.rpc.length, 0);
  }
});

test('la función rechaza un aviso con firma falsa y lee el contenido como llega', async () => {
  Object.assign(process.env, { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_KEY: 'x', SQUARE_ACCESS_TOKEN: 'x', SQUARE_WEBHOOK_SIGNATURE_KEY: 'clave' });
  const servidor = http.createServer((req, res) => { res.status = (c) => { res.statusCode = c; return res; }; res.json = (b) => res.end(JSON.stringify(b)); handler(req, res); });
  await new Promise((r) => servidor.listen(0, r)); const { port } = servidor.address();
  const enviar = (cuerpo, firma) => fetch(`http://localhost:${port}/api/pos-webhook`, { method: 'POST', body: cuerpo, headers: { 'content-type': 'application/json', 'x-square-hmacsha256-signature': firma } });
  const cuerpo = '{ "type": "customer.created",  "nota": "ñandú" }'; const firma = crypto.createHmac('sha256', 'clave').update(`https://localhost:${port}/api/pos-webhook${cuerpo}`).digest('base64');
  const log = console.log; console.log = () => {};
  try {
    assert.equal((await callar(() => enviar(cuerpo, 'falsa'))).status, 401);
    const bien = await enviar(cuerpo, firma); assert.equal(bien.status, 200); assert.deepEqual(await bien.json(), { ok: true, omitido: 'sin cobro' });
  } finally { console.log = log; servidor.close(); }
});
