import { supabase } from './supabase';
import { leerCatalogoDiseno } from './diseno-datos';

export const cargarCatalogoDiseno = () => leerCatalogoDiseno(supabase);

export async function listarDisenos(customerId) {
  if (!supabase || !customerId) return [];
  const { data, error } = await supabase.from('disenos').select('id, created_at, respuestas, resultado')
    .eq('customer_id', customerId).eq('estado', 'lista').order('created_at', { ascending: false }).limit(20);
  if (error) { console.error('[disenos] listar:', error.message); return []; }
  return data;
}

export async function guardarDiseno(id, resultado) {
  const { error } = await supabase.from('disenos').update({ resultado }).eq('id', id);
  if (error) console.error('[disenos] guardar:', error.message);
}

export async function pedirDiseno(respuestas, fotos) {
  const { data: { session } } = await supabase.auth.getSession();
  let res;
  try {
    res = await fetch('/api/disenar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({ respuestas, fotos: fotos.map((f) => f.split(',')[1]) }),
    });
  } catch { throw new Error('Se ha cortado la conexión. Mira en «Tus diseños» antes de repetir: puede que ya esté hecho.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'No hemos podido preparar tu diseño. Inténtalo de nuevo en unos minutos.');
  return data;
}

const CARPETA = 'disenos';

/** Las imágenes ya creadas de un diseño, con un enlace privado que dura una hora. */
export async function listarImagenes(disenoId) {
  const { data, error } = await supabase.from('diseno_imagenes').select('id, propuesta, foto, noche, huella, ruta, se_ven, created_at')
    .eq('diseno_id', disenoId).eq('estado', 'lista').order('created_at', { ascending: false });
  if (error) { console.error('[disenos] imágenes:', error.message); return []; }
  if (!data.length) return [];
  const { data: enlaces } = await supabase.storage.from(CARPETA).createSignedUrls(data.map((x) => x.ruta), 3600);
  return data.map((x) => ({ ...x, url: enlaces?.find((y) => y.path === x.ruta)?.signedUrl || null }));
}

/** Pide el diseño puesto en todas las fotos a la vez, para que las macetas se repartan por el espacio entero. Tarda cerca de un minuto. */
export async function pedirImagenes({ diseno, propuesta, fotos, noche, solo }) {
  const { data: { session } } = await supabase.auth.getSession();
  let res;
  try {
    res = await fetch('/api/imaginar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({ diseno, propuesta, noche, solo, fotos: fotos.map((f) => f.split(',')[1]) }),
    });
  } catch { throw Object.assign(new Error('Se ha cortado la conexión, pero las imágenes se siguen creando. Vuelve en un minuto.'), { cortada: true }); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'No hemos podido crear las imágenes. Inténtalo de nuevo en un rato.');
  return data.imagenes;
}

export async function borrarImagen(ruta) {
  const { error } = await supabase.storage.from(CARPETA).remove([ruta]);
  if (error) throw new Error('No se ha podido borrar. Inténtalo de nuevo.');
}
