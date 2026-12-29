import { supabase } from './supabase';
import { nombreProducto } from './producto';
import { fetchOrders } from './db';
import { prepararFoto } from './foto';
import { hoyISO, repartirPedidos, responder } from './cuidados';
import { verCasa } from './casa';
import { compartida } from './casa-datos';

const CAMPOS = 'id, sku, nombre, color, talla, imagen_url, subfamily:product_subfamilies(slug, family:product_families(slug))';
const leer = async (consulta) => { const { data, error } = await consulta; if (error) throw new Error(error.message); return data || []; };
const productos = (columna, valores) => (valores.length ? leer(supabase.from('products').select(CAMPOS).in(columna, valores)) : []);

// Las compras que no quiere poner en la casa (un regalo, por ejemplo). Se recuerda en este móvil, para que los demás no lo vean.
const NO_EN_CASA = 'selva_compras_no';
const apartadas = () => { try { return JSON.parse(localStorage.getItem(NO_EN_CASA)) || []; } catch { return []; } };
export const apartarCompra = (compra) => { try { localStorage.setItem(NO_EN_CASA, JSON.stringify([...apartadas(), compra].slice(-200))); } catch { /* modo privado */ } };

/** Todo lo de «Mi Selva»: las plantas y los sitios de la casa. Quien vive solo ve sus compras apuntadas; si comparte casa, se le pregunta antes. */
export async function cargarSelva(customerId) {
  const hoy = hoyISO();
  const [guardadas, zonas, especies, etiquetas, pedidos, casa, hechosHoy] = await Promise.all([
    leer(supabase.from('plantas_cliente').select('*').order('created_at')), // las reglas de la base de datos solo dejan ver las de su casa
    leer(supabase.from('zonas_cliente').select('*').order('created_at')),
    leer(supabase.from('especies').select('*').order('nombre')),
    leer(supabase.from('producto_etiquetas').select('product_id, tipo, especie, diametro_cm')),
    fetchOrders(customerId),
    verCasa(),
    leer(supabase.from('cuidados_hechos').select('planta_id, customer_id, que, respuesta').eq('dia', hoy).neq('customer_id', customerId)), // lo que han hecho hoy los demás
  ]);
  const lineas = pedidos.flatMap((o) => (Array.isArray(o.items) ? o.items : [])).filter(Boolean);
  const ids = new Set([...lineas.map((l) => l.product_id), ...guardadas.map((p) => p.product_id), ...etiquetas.filter((e) => e.tipo === 'planta').map((e) => e.product_id)].filter(Boolean));
  const [porId, porSku] = await Promise.all([productos('id', [...ids]), productos('sku', [...new Set(lineas.filter((l) => !l.product_id && l.sku).map((l) => l.sku))])]);
  const catalogo = [...new Map([...porId, ...porSku].map((p) => [p.id, p])).values()];

  const { plantas: compradas, flores } = repartirPedidos(pedidos, catalogo, etiquetas, hoy);
  const fuera = apartadas();
  const nuevas = compradas.filter((c) => !guardadas.some((p) => p.compra === c.compra) && !fuera.includes(c.compra))
    .map(({ producto, ...c }) => ({ ...c, customer_id: customerId, nombre: nombreProducto(producto).slice(0, 80) }));
  let todas = guardadas;
  const preguntar = compartida(casa);
  if (nuevas.length && !preguntar) {
    const { error } = await supabase.from('plantas_cliente').upsert(nuevas, { onConflict: 'customer_id,compra', ignoreDuplicates: true });
    if (error) console.error('[plantas] apuntar compras:', error.message);
    todas = await leer(supabase.from('plantas_cliente').select('*').order('created_at'));
  }
  // La foto de cada especie es la de un producto nuestro de esa especie.
  const fotos = Object.fromEntries(etiquetas.filter((e) => e.especie).map((e) => [e.especie, catalogo.find((p) => p.id === e.product_id)]).filter(([, p]) => p));
  const vivas = todas.filter((p) => !p.baja_el); const conFoto = vivas.filter((p) => p.con_foto);
  const { data: enlaces } = conFoto.length ? await supabase.storage.from('plantas').createSignedUrls(conFoto.map(rutaFoto), 3600) : { data: [] };
  const mias = Object.fromEntries(conFoto.map((p, i) => [p.id, enlaces?.[i]?.signedUrl]).filter(([, u]) => u));
  return { plantas: vivas, mias, zonas, especies, flores, fotos, catalogo, casa, hechosHoy, porPoner: preguntar ? nuevas : [] };
}

const rutaFoto = (p) => `${p.customer_id}/${p.id}.jpg`;
/** La foto que hace el cliente a su planta. Se reduce en el móvil y se guarda en privado. */
export async function ponerFoto(planta, file) {
  const src = await prepararFoto(file, 900, 900_000); const datos = await (await fetch(src)).blob();
  const { error } = await supabase.storage.from('plantas').upload(rutaFoto(planta), datos, { contentType: 'image/jpeg', upsert: true, cacheControl: '3600' });
  if (error) throw new Error(error.message);
  return { src, planta: await cambiarPlanta(planta.id, { con_foto: true }) };
}

/** Alguien ha cambiado la planta entre que se cargó y ahora. Lleva qué ha sido lo último, para poder contarlo. */
async function adelantado(planta) {
  const [h] = await historia(planta.id); const ultimo = h?.dia === hoyISO() ? h : null;
  return Object.assign(new Error('la planta ha cambiado'), { adelantado: true, ultimo });
}
/** Guarda una respuesta. Si otra persona de la casa se ha adelantado, no la pisa. Devuelve la planta como queda y cómo deshacerlo. */
export async function guardarRespuesta(planta, que, datos, yo) {
  const { cambios, hecho } = responder(planta, que, datos);
  const antes = Object.fromEntries(Object.keys(cambios).map((k) => [k, planta[k] ?? null]));
  const cambiar = async (c, version) => {
    const { data, error } = await supabase.from('plantas_cliente').update(c).eq('id', planta.id).eq('version', version).select('*');
    if (error) throw new Error(error.message); if (!data.length) throw await adelantado(planta); return data[0];
  };
  const queda = await cambiar(cambios, planta.version);
  let apuntado = null;
  if (hecho) {
    const { data, error } = await supabase.from('cuidados_hechos').insert({ ...hecho, nota: datos.nota?.slice(0, 2000) || null, dia: datos.hoy, planta_id: planta.id, customer_id: yo }).select('id').single();
    if (error) console.error('[plantas] historia:', error.message); else apuntado = data.id;
  }
  return { planta: queda, deshacer: async () => { const vuelve = await cambiar(antes, queda.version); if (apuntado) await supabase.from('cuidados_hechos').delete().eq('id', apuntado); return vuelve; } };
}

const uno = async (consulta) => { const { data, error } = await consulta.select('*').single(); if (error) throw new Error(error.message); return data; };
export const crearZona = (customer_id, z) => uno(supabase.from('zonas_cliente').insert({ customer_id, ...z }));
export const cambiarZona = (id, z) => uno(supabase.from('zonas_cliente').update(z).eq('id', id));
export async function borrarZona(id) { const { error } = await supabase.from('zonas_cliente').delete().eq('id', id); if (error) throw new Error(error.message); }
export const crearPlanta = (customer_id, p) => uno(supabase.from('plantas_cliente').insert({ customer_id, ...p }));
export const cambiarPlanta = (id, p) => uno(supabase.from('plantas_cliente').update(p).eq('id', id));
export async function apuntarFoto(planta, nota, yo) { const { error } = await supabase.from('cuidados_hechos').insert({ que: 'foto', nota: nota.slice(0, 2000), planta_id: planta.id, customer_id: yo }); if (error) console.error('[plantas] foto:', error.message); }
export async function historia(plantaId, cuantos = 12) { try { return await leer(supabase.from('cuidados_hechos').select('id, dia, que, respuesta, nota, customer_id, created_at').eq('planta_id', plantaId).order('created_at', { ascending: false }).limit(cuantos)); } catch { return []; } }
export async function guardarCP(customerId, codigo_postal) { const { data, error } = await supabase.from('customers').update({ codigo_postal }).eq('id', customerId).select('id'); if (error || !data?.length) throw new Error(error?.message || 'sin permiso'); }
export async function saldoFotos() { const { data, error } = await supabase.rpc('mis_fotos_ia'); if (error) { console.error('[fotos]', error.message); return null; } return data; }
