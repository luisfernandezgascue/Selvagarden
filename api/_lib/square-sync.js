// Sincronización Supabase → Square. Con aplicar = false es un simulacro: solo lee.
import { planificarProductos } from './square-plan.js';
import { leerCatalogo, claveRepeticion } from './square.js';

const TAMANO_LOTE = 200;
const PAGINA = 1000; // Supabase devuelve como máximo 1.000 filas por consulta

export const DESCUENTOS = [
  { name: 'Alhambra 5%', percentage: '5.0' },
  { name: 'Versailles 10%', percentage: '10.0' },
  { name: 'Babilonia 15%', percentage: '15.0' },
];
const TEXTO_NIVEL = { alhambra: '5% descuento', versailles: '10% descuento', babilonia: '15% descuento' };

async function leerTabla(supabase, tabla) {
  const filas = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase.from(tabla).select('*').order('id').range(desde, desde + PAGINA - 1);
    if (error) throw new Error(`No se pudo leer ${tabla}: ${error.message}`);
    filas.push(...(data || []));
    if (!data || data.length < PAGINA) return filas;
  }
}

async function guardarEnlace(supabase, tabla, id, valores) {
  const { error } = await supabase.from(tabla).update(valores).eq('id', id);
  if (error) throw new Error(`No se pudo guardar el enlace en ${tabla}: ${error.message}`);
}

function exigirColumna(filas, columna) {
  if (filas.length && !(columna in filas[0])) {
    throw new Error(`Falta la columna ${columna} en Supabase: aplica antes la migración 20261224_columnas_square.sql`);
  }
}

// ── Productos ────────────────────────────────────────────────────────────────
async function enviarProductos(sq, plan) {
  const cambios = [...plan.crear, ...plan.actualizar];
  const nuevos = new Map(); // id provisional → id de Square
  for (let i = 0; i < cambios.length; i += TAMANO_LOTE) {
    const objects = cambios.slice(i, i + TAMANO_LOTE).map((c) => c.objeto);
    const r = await sq('POST', '/catalog/batch-upsert', {
      idempotency_key: claveRepeticion(objects),
      batches: [{ objects }],
    });
    for (const m of r.id_mappings || []) nuevos.set(m.client_object_id, m.object_id);
  }
  return nuevos;
}

export async function sincronizarProductos({ supabase, sq, aplicar }) {
  const productos = await leerTabla(supabase, 'products');
  if (aplicar) exigirColumna(productos, 'square_item_id');

  let plan = planificarProductos(productos, await leerCatalogo(sq, 'ITEM'));
  const resumen = {
    total: productos.length,
    creados: plan.crear.length,
    actualizados: plan.actualizar.length,
    iguales: plan.iguales.length,
    detalle: plan.actualizar.slice(0, 20).map((a) => `${a.producto.sku}: ${a.cambios.join(', ')}`),
    desactivados: plan.desactivados,
    solo_en_square: plan.soloEnSquare.length,
    avisos: plan.avisos,
  };
  if (!aplicar) return resumen;

  let nuevos;
  try {
    nuevos = await enviarProductos(sq, plan);
  } catch (e) {
    // Alguien cambió el artículo mientras tanto: se vuelve a leer y se reintenta una sola vez.
    if (!e.codigos?.includes('VERSION_MISMATCH')) throw e;
    plan = planificarProductos(productos, await leerCatalogo(sq, 'ITEM'));
    nuevos = await enviarProductos(sq, plan);
  }

  // Solo se escribe en Supabase el enlace que cambia: cada cambio en products avisa también a Shopify.
  for (const c of plan.crear) {
    const id = nuevos.get(c.objeto.id);
    if (id) await guardarEnlace(supabase, 'products', c.producto.id, { square_item_id: id });
  }
  for (const e of plan.enlaces) await guardarEnlace(supabase, 'products', e.id, { square_item_id: e.square_item_id });
  return resumen;
}

// ── Clientes ─────────────────────────────────────────────────────────────────
const notaCliente = (c) => [
  (c.nivel_lealtad || 'sin_nivel').toUpperCase(),
  TEXTO_NIVEL[c.nivel_lealtad] || 'Sin descuento',
  c.numero_socio,
].filter(Boolean).join(' · ');

async function buscarCliente(sq, c) {
  if (c.numero_socio) {
    const r = await sq('POST', '/customers/search', {
      query: { filter: { reference_id: { exact: c.numero_socio } } }, limit: 1,
    });
    if (r.customers?.[0]) return r.customers[0];
  }
  const enlace = c.square_customer_id ?? c.shopify_customer_id;
  if (!enlace) return null;
  try {
    return (await sq('GET', `/customers/${encodeURIComponent(enlace)}`)).customer || null;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

export async function sincronizarClientes({ supabase, sq, aplicar }) {
  const clientes = await leerTabla(supabase, 'customers');
  if (aplicar) exigirColumna(clientes, 'square_customer_id');
  const r = { total: clientes.length, creados: 0, actualizados: 0, iguales: 0, avisos: [] };

  for (const c of clientes) {
    try {
      const note = notaCliente(c);
      let enSquare = await buscarCliente(sq, c);
      if (!enSquare) {
        r.creados++;
        if (!aplicar) continue;
        enSquare = (await sq('POST', '/customers', {
          idempotency_key: claveRepeticion({ cliente: c.id }),
          given_name: c.nombre || 'Cliente',
          ...(c.email ? { email_address: c.email } : {}),
          ...(c.telefono ? { phone_number: c.telefono } : {}),
          ...(c.numero_socio ? { reference_id: c.numero_socio } : {}),
          note,
        })).customer;
      } else if (enSquare.note !== note) {
        r.actualizados++;
        if (aplicar) await sq('PUT', `/customers/${encodeURIComponent(enSquare.id)}`, { note });
      } else {
        r.iguales++;
      }
      if (aplicar && enSquare?.id && c.square_customer_id !== enSquare.id) {
        await guardarEnlace(supabase, 'customers', c.id, { square_customer_id: enSquare.id });
      }
    } catch (e) {
      r.avisos.push(`Socio ${c.numero_socio || 'sin número'}: ${e.message}`);
    }
  }
  return r;
}

// ── Descuentos de nivel ──────────────────────────────────────────────────────
export async function sincronizarDescuentos({ sq, aplicar }) {
  const nombres = new Set((await leerCatalogo(sq, 'DISCOUNT')).map((o) => o.discount_data?.name));
  const faltan = DESCUENTOS.filter((d) => !nombres.has(d.name));
  if (aplicar && faltan.length) {
    const objects = faltan.map((d) => ({
      type: 'DISCOUNT',
      id: `#discount_${d.name.replace(/\W+/g, '_').toLowerCase()}`,
      discount_data: { name: d.name, discount_type: 'FIXED_PERCENTAGE', percentage: d.percentage },
    }));
    await sq('POST', '/catalog/batch-upsert', { idempotency_key: claveRepeticion(objects), batches: [{ objects }] });
  }
  return { total: DESCUENTOS.length, creados: faltan.length, iguales: DESCUENTOS.length - faltan.length, avisos: [] };
}
