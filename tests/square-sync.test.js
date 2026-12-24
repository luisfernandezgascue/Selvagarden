import test from 'node:test';
import assert from 'node:assert/strict';
import { planificarProductos, nombreEnCaja } from '../api/_lib/square-plan.js';
import { sincronizarProductos, sincronizarClientes, sincronizarDescuentos } from '../api/_lib/square-sync.js';
import { ErrorSquare, leerCatalogo, claveRepeticion } from '../api/_lib/square.js';
import { administrador } from '../api/_lib/admin.js';
import { resumirSincronizacion } from '../src/lib/sincronizacion.js';

// ── Square falso: guarda artículos y clientes, pagina de 40 en 40 y comprueba versiones ──
function squareFalso() {
  const catalogo = new Map();
  const clientes = new Map();
  const respuestas = new Map();
  const llamadas = [];
  let n = 0;
  let version = 1000;

  async function sq(metodo, ruta, cuerpo) {
    llamadas.push(`${metodo} ${ruta}`);
    if (ruta === '/catalog/search') {
      const todos = [...catalogo.values()].filter((o) => cuerpo.object_types.includes(o.type));
      const desde = Number(cuerpo.cursor || 0);
      const cursor = desde + 40 < todos.length ? String(desde + 40) : undefined;
      return structuredClone({ objects: todos.slice(desde, desde + 40), cursor });
    }
    if (ruta === '/catalog/batch-upsert') {
      if (respuestas.has(cuerpo.idempotency_key)) return respuestas.get(cuerpo.idempotency_key);
      const objetos = cuerpo.batches.flatMap((b) => b.objects);
      for (const o of objetos) {
        if (!o.id.startsWith('#') && catalogo.get(o.id)?.version !== o.version) {
          throw new ErrorSquare('versión distinta', 409, ['VERSION_MISMATCH']);
        }
      }
      const id_mappings = [];
      const real = (id) => {
        if (!id.startsWith('#')) return id;
        const object_id = `SQ${++n}`;
        id_mappings.push({ client_object_id: id, object_id });
        return object_id;
      };
      version++;
      for (const o of structuredClone(objetos)) {
        o.id = real(o.id);
        o.version = version;
        for (const v of o.item_data?.variations || []) { v.id = real(v.id); v.version = version; v.item_variation_data.item_id = o.id; }
        if (o.item_data) {
          o.item_data.description_plaintext = (o.item_data.description_html || '').replace(/<[^>]+>/g, '');
          o.item_data.description = o.item_data.description_plaintext;
        }
        o.created_at = o.updated_at = '2026-12-24T00:00:00Z';
        o.is_deleted = false;
        catalogo.set(o.id, o);
      }
      respuestas.set(cuerpo.idempotency_key, { id_mappings });
      return { id_mappings };
    }
    if (ruta === '/customers/search') {
      const ref = cuerpo.query.filter.reference_id.exact;
      return { customers: [...clientes.values()].filter((c) => c.reference_id === ref) };
    }
    if (ruta === '/customers') { const c = { ...cuerpo, id: `CL${++n}` }; clientes.set(c.id, c); return { customer: c }; }
    const c = clientes.get(ruta.split('/').pop());
    if (!c) throw new ErrorSquare('no existe', 404, ['NOT_FOUND']);
    if (metodo === 'PUT') Object.assign(c, cuerpo);
    return { customer: c };
  }
  return { sq, catalogo, clientes, llamadas, escrituras: () => llamadas.filter((l) => /batch-upsert|PUT|POST \/customers$/.test(l)) };
}

// ── Supabase falso, con el límite real de 1.000 filas por consulta ──
function supabaseFalso(tablas) {
  const escrituras = [];
  return {
    tablas, escrituras,
    from: (t) => ({
      select: () => ({ order: () => ({ range: async (a, b) => ({ data: structuredClone(tablas[t].slice(a, Math.min(b + 1, a + 1000))), error: null }) }) }),
      update: (valores) => ({ eq: async (_c, id) => { escrituras.push({ t, id, valores }); Object.assign(tablas[t].find((f) => f.id === id), valores); return { error: null }; } }),
    }),
  };
}

const producto = (i, extra = {}) => ({
  id: `p${i}`, sku: `2-IN-${2000 + i}-00-P12`, nombre: `PLANTA ${i}`, color: '00', talla: 'P12', descripcion: `Texto ${i}`,
  precio_venta: 10 + i, activo: true, sync_pos: true, bc_item_id: null, square_item_id: null, ...extra,
});
const noventa = () => Array.from({ length: 90 }, (_, i) => producto(i));
const correr = (s, f, aplicar = true) => sincronizarProductos({ supabase: s, sq: f.sq, aplicar });

test('dos sincronizaciones seguidas dejan 90 artículos, y la segunda no escribe nada', async () => {
  const f = squareFalso(); const s = supabaseFalso({ products: noventa() });
  const a = await correr(s, f);
  assert.equal(a.creados, 90); assert.equal(f.catalogo.size, 90);
  assert.ok(s.tablas.products.every((p) => p.square_item_id));
  const antes = f.escrituras().length; const enlaces = s.escrituras.length;
  const b = await correr(s, f);
  assert.deepEqual([b.creados, b.actualizados, b.iguales], [0, 0, 90]);
  assert.equal(f.catalogo.size, 90);
  assert.equal(f.escrituras().length, antes);
  assert.equal(s.escrituras.length, enlaces, 'no toca Supabase, que avisaría a Shopify');
});

test('sin enlaces guardados tampoco duplica: encuentra el artículo por su código', async () => {
  const f = squareFalso(); const s = supabaseFalso({ products: noventa() });
  await correr(s, f);
  s.tablas.products.forEach((p) => { p.square_item_id = null; p.sku = p.sku.toLowerCase(); });
  const r = await correr(s, f, false);
  assert.equal(r.creados, 0);
});

test('el simulacro no escribe en Square ni en Supabase', async () => {
  const f = squareFalso(); const s = supabaseFalso({ products: noventa(), customers: [{ id: 'c1', numero_socio: 'SG-1' }] });
  const r = await correr(s, f, false);
  const c = await sincronizarClientes({ supabase: s, sq: f.sq, aplicar: false });
  const d = await sincronizarDescuentos({ sq: f.sq, aplicar: false });
  assert.deepEqual([r.creados, c.creados, d.creados], [90, 1, 3]);
  assert.equal(f.escrituras().length, 0); assert.equal(s.escrituras.length, 0);
});

test('un cambio de precio conserva lo que se puso en Square', async () => {
  const f = squareFalso(); const s = supabaseFalso({ products: [producto(1)] });
  await correr(s, f);
  const [item] = f.catalogo.values();
  Object.assign(item.item_data, { tax_ids: ['IVA10'], categories: [{ id: 'CAT' }], image_ids: ['IMG'] });
  item.present_at_all_locations = false; item.present_at_location_ids = ['L1'];
  Object.assign(item.item_data.variations[0].item_variation_data, { track_inventory: true, name: 'Maceta 12' });
  s.tablas.products[0].precio_venta = 19.99;
  const r = await correr(s, f);
  assert.deepEqual(r.detalle, ['2-IN-2001-00-P12: precio']);
  const [d] = f.catalogo.values(); const v = d.item_data.variations[0].item_variation_data;
  assert.equal(v.price_money.amount, 1999);
  assert.deepEqual([d.item_data.tax_ids, d.item_data.categories, d.item_data.image_ids, d.present_at_location_ids, v.track_inventory, v.name],
    [['IVA10'], [{ id: 'CAT' }], ['IMG'], ['L1'], true, 'Maceta 12']);
  assert.equal(d.item_data.description_plaintext, 'Texto 1', 'la descripción no se pierde');
});

test('si alguien cambia el artículo a la vez, vuelve a leer y reintenta', async () => {
  const f = squareFalso(); const s = supabaseFalso({ products: [producto(1)] });
  await correr(s, f);
  s.tablas.products[0].precio_venta = 50;
  let primera = true;
  const sq = async (m, r, c) => {
    if (r === '/catalog/batch-upsert' && primera) { primera = false; [...f.catalogo.values()][0].version = 7777; }
    return f.sq(m, r, c);
  };
  await sincronizarProductos({ supabase: s, sq, aplicar: true });
  assert.equal([...f.catalogo.values()][0].item_data.variations[0].item_variation_data.price_money.amount, 5000);
  assert.equal(f.catalogo.size, 1);
});

test('código repetido en Square: usa el enlazado, avisa y no borra', async () => {
  const f = squareFalso(); const s = supabaseFalso({ products: [producto(1)] });
  await correr(s, f);
  const [uno] = f.catalogo.values();
  f.catalogo.set('COPIA', { ...structuredClone(uno), id: 'COPIA' });
  s.tablas.products[0].precio_venta = 30;
  const r = await correr(s, f);
  assert.match(r.avisos[0], /repetido 2 veces.*se usa el enlazado/);
  assert.equal(f.catalogo.size, 2);
  assert.equal(f.catalogo.get(uno.id).item_data.variations[0].item_variation_data.price_money.amount, 3000);
  assert.equal(f.catalogo.get('COPIA').item_data.variations[0].item_variation_data.price_money.amount, 1100);
  s.tablas.products[0].square_item_id = null;
  const sinEnlace = await correr(s, f);
  assert.match(sinEnlace.avisos[0], /no se toca/); assert.equal(sinEnlace.creados + sinEnlace.actualizados, 0);
});

test('producto desactivado: se avisa y sigue en Square', async () => {
  const f = squareFalso(); const s = supabaseFalso({ products: [producto(1), producto(2)] });
  await correr(s, f);
  s.tablas.products[1].activo = false;
  const r = await correr(s, f);
  assert.deepEqual(r.desactivados.map((d) => d.sku), ['2-IN-2002-00-P12']);
  assert.equal(r.solo_en_square, 0); assert.equal(f.catalogo.size, 2);
});

test('no devuelve a Square los campos que son de solo lectura', () => {
  const v = { type: 'ITEM_VARIATION', id: 'V', version: 5, created_at: 'x', updated_at: 'x', is_deleted: false, item_variation_data: { item_id: 'I', sku: '2-IN-2001-00-P12', channels: ['CH'] } };
  const item = { type: 'ITEM', id: 'I', version: 5, created_at: 'x', updated_at: 'x', is_deleted: false, item_data: { name: 'viejo', description: 'a', description_plaintext: 'a', description_html: '<p>a</p>', channels: ['CH'], variations: [v] } };
  const { objeto } = planificarProductos([producto(1)], [item]).actualizar[0];
  assert.deepEqual(Object.keys(objeto).sort(), ['id', 'item_data', 'type', 'version']);
  assert.deepEqual(Object.keys(objeto.item_data).sort(), ['description_html', 'name', 'variations']);
  assert.deepEqual(Object.keys(objeto.item_data.variations[0]).sort(), ['id', 'item_variation_data', 'type', 'version']);
  assert.equal(objeto.item_data.variations[0].item_variation_data.channels, undefined);
  assert.equal(item.item_data.name, 'viejo', 'no modifica el original');
});

test('sin precio o sin código no se envía a caja', () => {
  const plan = planificarProductos([producto(1, { precio_venta: null }), producto(2, { sku: '' })], []);
  assert.equal(plan.crear.length, 0); assert.equal(plan.avisos.length, 2);
});

test('si cambia el código en Supabase, se actualiza el mismo artículo', async () => {
  const f = squareFalso(); const s = supabaseFalso({ products: [producto(1)] });
  await correr(s, f);
  s.tablas.products[0].sku = 'NUEVO-1';
  const r = await correr(s, f);
  assert.equal(r.creados, 0); assert.equal(f.catalogo.size, 1);
  assert.equal([...f.catalogo.values()][0].item_data.variations[0].item_variation_data.sku, 'NUEVO-1');
});

test('más de 1.000 productos: los lee y los envía todos', async () => {
  const f = squareFalso(); const s = supabaseFalso({ products: Array.from({ length: 2300 }, (_, i) => producto(i)) });
  await correr(s, f);
  assert.equal(f.catalogo.size, 2300);
  assert.equal((await leerCatalogo(f.sq, 'ITEM')).length, 2300);
  assert.equal((await correr(s, f, false)).iguales, 2300);
});

test('sin la migración aplicada no llega a escribir en Square', async () => {
  const f = squareFalso(); const fila = producto(1); delete fila.square_item_id;
  const s = supabaseFalso({ products: [fila] });
  await assert.rejects(correr(s, f), /migración/);
  assert.equal(f.escrituras().length, 0);
  assert.equal((await correr(s, f, false)).creados, 1, 'el simulacro sí funciona');
});

test('clientes: busca por número de socio, no duplica y solo escribe si cambia la nota', async () => {
  const f = squareFalso();
  const s = supabaseFalso({ customers: [{ id: 'c1', numero_socio: 'SG-000001', nombre: 'Prueba', nivel_lealtad: 'alhambra', square_customer_id: null }] });
  const run = () => sincronizarClientes({ supabase: s, sq: f.sq, aplicar: true });
  assert.equal((await run()).creados, 1);
  s.tablas.customers[0].square_customer_id = null;
  assert.equal((await run()).iguales, 1); assert.equal(f.clientes.size, 1);
  assert.ok(s.tablas.customers[0].square_customer_id);
  s.tablas.customers[0].nivel_lealtad = 'versailles';
  assert.equal((await run()).actualizados, 1);
  assert.equal([...f.clientes.values()][0].note, 'VERSAILLES · 10% descuento · SG-000001');
});

test('dos pulsaciones seguidas llevan la misma clave; pasados 10 minutos, otra', () => {
  const t = 1_800_000_000_000;
  assert.equal(claveRepeticion([1], t), claveRepeticion([1], t + 1000));
  assert.notEqual(claveRepeticion([1], t), claveRepeticion([1], t + 600_000));
  assert.ok(claveRepeticion([1]).length <= 128);
});

test('nombre en caja igual que hasta ahora', () => {
  assert.equal(nombreEnCaja({ nombre: 'CESTA L', color: 'NA', talla: 'L' }), 'CESTA L NA L');
  assert.equal(nombreEnCaja({ nombre: 'MENTA', color: '00', talla: 'P12' }), 'MENTA P12');
});

test('solo entra un administrador con sesión y correo confirmado', async () => {
  const { ADMIN_EMAILS } = await import('../src/lib/admin.js');
  const con = (user) => ({ auth: { getUser: async () => ({ data: { user }, error: user ? null : new Error('x') }) } });
  const pet = { headers: { authorization: 'Bearer t' } };
  assert.equal(await administrador({ headers: {} }, con({ email: ADMIN_EMAILS[0], email_confirmed_at: 'x' })), null);
  assert.equal(await administrador(pet, con(null)), null);
  assert.equal(await administrador(pet, con({ email: 'otro@ejemplo.es', email_confirmed_at: 'x' })), null);
  assert.equal(await administrador(pet, con({ email: ADMIN_EMAILS[0], email_confirmed_at: null })), null);
  assert.ok(await administrador(pet, con({ email: ADMIN_EMAILS[0], email_confirmed_at: 'x' })));
});

test('el resumen para la pantalla cuenta los cambios pendientes', () => {
  const r = resumirSincronizacion({ simulacro: true, productos: { creados: 1, actualizados: 2, iguales: 87, detalle: [], avisos: ['ojo'] }, descuentos: { creados: 0, iguales: 3 } });
  assert.equal(r.pendientes, 3); assert.match(r.texto, /No se ha cambiado nada/); assert.match(r.texto, /Aviso: ojo/);
});
