import { supabase } from './supabase';
import { nombreProducto } from './producto';
import { fetchOrders } from './db';
import { prepararFoto } from './foto';
import { hoyISO, repartirPedidos, responder } from './cuidados';

const CAMPOS = 'id, sku, nombre, color, talla, imagen_url, subfamily:product_subfamilies(slug, family:product_families(slug))';
const leer = async (consulta) => { const { data, error } = await consulta; if (error) throw new Error(error.message); return data || []; };
const productos = (columna, valores) => (valores.length ? leer(supabase.from('products').select(CAMPOS).in(columna, valores)) : []);

/** Todo lo de «Mi Selva». Las plantas compradas se apuntan solas, una vez cada una. */
export async function cargarSelva(customerId) {
  const hoy = hoyISO();
  const [guardadas, zonas, especies, etiquetas, pedidos] = await Promise.all([
    leer(supabase.from('plantas_cliente').select('*').eq('customer_id', customerId).order('created_at')),
    leer(supabase.from('zonas_cliente').select('*').eq('customer_id', customerId).order('created_at')),
    leer(supabase.from('especies').select('*').order('nombre')),
    leer(supabase.from('producto_etiquetas').select('product_id, tipo, especie, diametro_cm')),
    fetchOrders(customerId),
  ]);
  const lineas = pedidos.flatMap((o) => (Array.isArray(o.items) ? o.items : [])).filter(Boolean);
  const ids = new Set([...lineas.map((l) => l.product_id), ...guardadas.map((p) => p.product_id), ...etiquetas.filter((e) => e.tipo === 'planta').map((e) => e.product_id)].filter(Boolean));
  const [porId, porSku] = await Promise.all([productos('id', [...ids]), productos('sku', [...new Set(lineas.filter((l) => !l.product_id && l.sku).map((l) => l.sku))])]);
  const catalogo = [...new Map([...porId, ...porSku].map((p) => [p.id, p])).values()];

  const { plantas: compradas, flores } = repartirPedidos(pedidos, catalogo, etiquetas, hoy);
  const nuevas = compradas.filter((c) => !guardadas.some((p) => p.compra === c.compra))
    .map(({ producto, ...c }) => ({ ...c, customer_id: customerId, nombre: nombreProducto(producto).slice(0, 80) }));
  let todas = guardadas;
  if (nuevas.length) {
    const { error } = await supabase.from('plantas_cliente').upsert(nuevas, { onConflict: 'customer_id,compra', ignoreDuplicates: true });
    if (error) console.error('[plantas] apuntar compras:', error.message);
    todas = await leer(supabase.from('plantas_cliente').select('*').eq('customer_id', customerId).order('created_at'));
  }
  // La foto de cada especie es la de un producto nuestro de esa especie.
  const fotos = Object.fromEntries(etiquetas.filter((e) => e.especie).map((e) => [e.especie, catalogo.find((p) => p.id === e.product_id)]).filter(([, p]) => p));
  const vivas = todas.filter((p) => !p.baja_el); const conFoto = vivas.filter((p) => p.con_foto);
  const { data: enlaces } = conFoto.length ? await supabase.storage.from('plantas').createSignedUrls(conFoto.map(rutaFoto), 3600) : { data: [] };
  const mias = Object.fromEntries(conFoto.map((p, i) => [p.id, enlaces?.[i]?.signedUrl]).filter(([, u]) => u));
  return { plantas: vivas, mias, zonas, especies, flores, fotos, catalogo };
}

const rutaFoto = (p) => `${p.customer_id}/${p.id}.jpg`;
/** La foto que hace el cliente a su planta. Se reduce en el móvil y se guarda en privado. */
export async function ponerFoto(planta, file) {
  const src = await prepararFoto(file, 900, 900_000); const datos = await (await fetch(src)).blob();
  const { error } = await supabase.storage.from('plantas').upload(rutaFoto(planta), datos, { contentType: 'image/jpeg', upsert: true, cacheControl: '3600' });
  if (error) throw new Error(error.message);
  return { src, planta: await cambiarPlanta(planta.id, { con_foto: true }) };
}

/** Guarda una respuesta. Devuelve la planta como queda y cómo deshacerlo. */
export async function guardarRespuesta(planta, que, datos) {
  const { cambios, hecho } = responder(planta, que, datos);
  const antes = Object.fromEntries(Object.keys(cambios).map((k) => [k, planta[k] ?? null]));
  const cambiar = async (c) => { const { data, error } = await supabase.from('plantas_cliente').update(c).eq('id', planta.id).select('id'); if (error || !data?.length) throw new Error(error?.message || 'sin permiso'); };
  await cambiar(cambios);
  let apuntado = null;
  if (hecho) {
    const { data, error } = await supabase.from('cuidados_hechos').insert({ ...hecho, nota: datos.nota?.slice(0, 2000) || null, dia: datos.hoy, planta_id: planta.id, customer_id: planta.customer_id }).select('id').single();
    if (error) console.error('[plantas] historia:', error.message); else apuntado = data.id;
  }
  return { planta: { ...planta, ...cambios }, deshacer: async () => { await cambiar(antes); if (apuntado) await supabase.from('cuidados_hechos').delete().eq('id', apuntado); return planta; } };
}

const uno = async (consulta) => { const { data, error } = await consulta.select('*').single(); if (error) throw new Error(error.message); return data; };
export const crearZona = (customer_id, z) => uno(supabase.from('zonas_cliente').insert({ customer_id, ...z }));
export const cambiarZona = (id, z) => uno(supabase.from('zonas_cliente').update(z).eq('id', id));
export async function borrarZona(id) { const { error } = await supabase.from('zonas_cliente').delete().eq('id', id); if (error) throw new Error(error.message); }
export const crearPlanta = (customer_id, p) => uno(supabase.from('plantas_cliente').insert({ customer_id, ...p }));
export const cambiarPlanta = (id, p) => uno(supabase.from('plantas_cliente').update(p).eq('id', id));
export async function apuntarFoto(planta, nota) { const { error } = await supabase.from('cuidados_hechos').insert({ que: 'foto', nota: nota.slice(0, 2000), planta_id: planta.id, customer_id: planta.customer_id }); if (error) console.error('[plantas] foto:', error.message); }
export async function historia(plantaId) { try { return await leer(supabase.from('cuidados_hechos').select('id, dia, que, respuesta, nota').eq('planta_id', plantaId).order('created_at', { ascending: false }).limit(12)); } catch { return []; } }
export async function guardarCP(customerId, codigo_postal) { const { data, error } = await supabase.from('customers').update({ codigo_postal }).eq('id', customerId).select('id'); if (error || !data?.length) throw new Error(error?.message || 'sin permiso'); }
export async function saldoFotos() { const { data, error } = await supabase.rpc('mis_fotos_ia'); if (error) { console.error('[fotos]', error.message); return null; } return data; }
