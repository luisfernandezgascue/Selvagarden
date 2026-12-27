import test from 'node:test';
import assert from 'node:assert/strict';
import { coleccionesDe } from '../api/_lib/colecciones.js';

Object.assign(process.env, { SHOPIFY_STORE_DOMAIN: 'tienda.test', SHOPIFY_CLIENT_ID: 'a', SHOPIFY_CLIENT_SECRET: 'b', WEBHOOK_SECRET: 'secreto', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_KEY: 'c' });
const { default: handler } = await import('../api/sync-product.js');

/** Shopify y Supabase de mentira. Devuelve lo que se ha enviado a Shopify. */
async function avisar(body, { subfamilia = [{ slug: 'exterior' }], estado = 200 } = {}) {
  const enviado = []; const antes = globalThis.fetch; const warn = console.warn; console.warn = () => {};
  globalThis.fetch = async (url, o = {}) => {
    const u = String(url);
    if (u.includes('/oauth/')) return Response.json({ access_token: 't', expires_in: 86399 });
    if (u.includes('product_subfamilies')) return Response.json(subfamilia, { status: estado });
    if (u.startsWith('https://base.test')) return new Response(null, { status: 204 });
    const { query, variables } = JSON.parse(o.body); enviado.push({ query, variables });
    const product = { id: 'gid://shopify/Product/1', variants: { nodes: [{ id: 'v1' }] } };
    return Response.json({ data: { productCreate: { product, userErrors: [] }, productUpdate: { product, userErrors: [] }, productVariantsBulkUpdate: { userErrors: [] }, publishablePublish: { userErrors: [] } } });
  };
  try {
    const res = await handler(new Request('https://app.test/api/sync-product', { method: 'POST', headers: { 'x-webhook-secret': 'secreto' }, body: JSON.stringify(body) }));
    return { codigo: res.status, cuerpo: await res.json(), producto: enviado.find((e) => /productCreate|productUpdate/.test(e.query)).variables.product };
  } finally { globalThis.fetch = antes; console.warn = warn; }
}
const nuevo = { sku: '2-EX-1', nombre: 'Olivo', precio_venta: 20, activo: true, subfamily_id: 'sub-1' };

test('un producto nuevo entra en la colección de su familia y de su subfamilia', async () => {
  const r = await avisar({ type: 'INSERT', record: nuevo });
  assert.equal(r.codigo, 200); assert.equal(r.cuerpo.colecciones, 2);
  assert.deepEqual(r.producto.collectionsToJoin, ['gid://shopify/Collection/699816542540', 'gid://shopify/Collection/699841610060']);
});

test('un cambio de precio no toca las colecciones: se ordenan en Shopify', async () => {
  const r = await avisar({ type: 'UPDATE', record: { ...nuevo, shopify_product_id: '1', precio_venta: 25 }, old_record: { ...nuevo, shopify_product_id: '1' } });
  assert.equal(r.cuerpo.action, 'updated'); assert.equal('collectionsToJoin' in r.producto, false);
});

test('si no se sabe la subfamilia, el producto se crea igual, sin colección', async () => {
  for (const x of [{ subfamilia: [] }, { subfamilia: [{ slug: 'nueva' }] }, { subfamilia: {}, estado: 500 }]) {
    const r = await avisar({ type: 'INSERT', record: nuevo }, x);
    assert.equal(r.codigo, 200); assert.equal(r.cuerpo.colecciones, 0); assert.equal('collectionsToJoin' in r.producto, false);
  }
});

test('todas las subfamilias con productos tienen colección, y ninguna repetida', () => {
  const todas = 'box centro-mesa funerarios plantas-arregladas ramilletes ramos flores-cortadas follaje fumigacion herramientas ornamental riego suelos sustratos vitaminas barro cestas herstera plastico aromaterapia mascotas miscelaneos packaging pinateria exterior interior'.split(' ');
  for (const s of todas) { const c = coleccionesDe(s); assert.ok(c.length, s); assert.equal(new Set(c).size, c.length, s); }
  assert.deepEqual([undefined, null, 'toString'].map(coleccionesDe), [[], [], []]);
});
