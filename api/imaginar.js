// «Así quedaría»: la foto del cliente con el diseño puesto. Una imagen por petición.
// La foto se usa y no se guarda; la imagen creada queda en la carpeta privada del cliente.
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { administrador } from './_lib/admin.js';
import { describirEscena } from './_lib/escena.js';
import { leerCatalogoDiseno } from '../src/lib/diseno-datos.js';
import { huella, IMAGENES_POR_DISENO, MAX_FOTOS } from '../src/lib/diseno.js';

export const config = { maxDuration: 120 };

const MODELO = process.env.IMAGEN_MODELO || 'google/gemini-nano-banana-3';
const POR_DISENO = Number(process.env.IMAGENES_POR_DISENO) || IMAGENES_POR_DISENO;
const AL_DIA = Number(process.env.IMAGENES_AL_DIA) || 100; // tope de gasto de toda la tienda
const ERROR = 'Ahora mismo no podemos crear la imagen. No se ha gastado: inténtalo de nuevo en un rato.';
const NO_ES_ESPACIO = 'En esta foto no reconozco una terraza, un balcón o un jardín. Prueba con otra.';
const FOTO_MAX = 1_600_000;

/** Pide la imagen por la pasarela de Vercel, que se identifica sola: no hace falta otra clave. */
export async function crearImagen(texto, foto, token) {
  const res = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(100_000),
    body: JSON.stringify({
      model: MODELO, modalities: ['text', 'image'], stream: false,
      messages: [{ role: 'user', content: [{ type: 'text', text: texto }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${foto}` } }] }],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Imagen ${res.status}: ${data.error?.type || ''} ${data.error?.message || ''}`);
  const m = data.choices?.[0]?.message;
  const [, tipo, base64] = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/s.exec(m?.images?.[0]?.image_url?.url || '') || [];
  if (!base64) { const e = new Error(`Sin imagen: ${String(m?.content || '').slice(0, 120)}`); e.noEsEspacio = /^\W*no\b/i.test(m?.content || ''); throw e; }
  return { tipo, datos: Buffer.from(base64, 'base64') };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = process.env;
  const pasarela = req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !pasarela) return res.status(500).json({ error: ERROR });
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

  const token = /^Bearer (.+)$/.exec(req.headers?.authorization || '')?.[1];
  const { data: sesion } = token ? await supabase.auth.getUser(token) : { data: null };
  const { data: cliente } = sesion?.user ? await supabase.from('customers').select('id').eq('auth_id', sesion.user.id).maybeSingle() : { data: null };
  if (!cliente) return res.status(401).json({ error: 'Entra con tu cuenta para ver tu espacio' });

  const { diseno, propuesta, foto, indice, noche } = req.body || {};
  if (typeof foto !== 'string' || foto.length > FOTO_MAX || !/^[A-Za-z0-9+/]+=*$/.test(foto)) return res.status(400).json({ error: 'No se ha podido leer la foto. Prueba con otra.' });
  if (!Number.isInteger(indice) || indice < 0 || indice >= MAX_FOTOS || !/^[0-9a-f-]{36}$/i.test(diseno || '')) return res.status(400).json({ error: ERROR });

  // El diseño sale siempre de la base de datos y tiene que ser suyo: del móvil solo llega cuál es.
  const { data: d } = await supabase.from('disenos').select('id, respuestas, resultado').eq('id', diseno).eq('customer_id', cliente.id).eq('estado', 'lista').maybeSingle();
  const p = d?.resultado?.propuestas?.find((x) => x.tipo === propuesta);
  if (!p) return res.status(404).json({ error: 'No encontramos ese diseño.' });

  const hoy = new Date(); hoy.setUTCHours(0, 0, 0, 0); const reciente = new Date(Date.now() - 150_000).toISOString();
  const cuentan = `estado.eq.lista,and(estado.eq.en_curso,created_at.gte.${reciente})`; // las que fallan no cuentan
  const [suyas, todas, admin] = await Promise.all([
    supabase.from('diseno_imagenes').select('id', { count: 'exact', head: true }).eq('diseno_id', d.id).or(cuentan),
    supabase.from('diseno_imagenes').select('id', { count: 'exact', head: true }).gte('created_at', hoy.toISOString()).or(cuentan),
    administrador(req, supabase),
  ]);
  if (suyas.error || todas.error) { console.error('[imaginar] límite:', (suyas.error || todas.error).message); return res.status(500).json({ error: ERROR }); }
  if (!admin && suyas.count >= POR_DISENO) return res.status(429).json({ error: `Este diseño ya tiene sus ${POR_DISENO} imágenes.` });
  if (todas.count >= AL_DIA) { console.error('[imaginar] tope diario alcanzado'); return res.status(429).json({ error: 'Hoy ya no podemos crear más imágenes. Vuelve mañana: tu diseño está guardado.' }); }

  const id = randomUUID();
  const { data: fila, error: e1 } = await supabase.from('diseno_imagenes')
    .insert({ id, diseno_id: d.id, customer_id: cliente.id, propuesta, foto: indice, noche: !!noche, huella: huella(p), modelo: MODELO })
    .select('id, propuesta, foto, noche, huella, created_at').single();
  if (e1) { console.error('[imaginar] guardar:', e1.message); return res.status(500).json({ error: ERROR }); }
  try {
    const catalogo = await leerCatalogoDiseno(supabase);
    const img = await crearImagen(describirEscena(p, d.respuestas, catalogo, !!noche), foto, pasarela);
    const ruta = `${cliente.id}/${d.id}/${id}.${img.tipo.split('/')[1]}`;
    const { error: e2 } = await supabase.storage.from('disenos').upload(ruta, img.datos, { contentType: img.tipo, cacheControl: '31536000' });
    if (e2) throw new Error(e2.message);
    const { error: e3 } = await supabase.from('diseno_imagenes').update({ estado: 'lista', ruta }).eq('id', id);
    if (e3) throw new Error(e3.message);
    return res.status(200).json({ ...fila, ruta });
  } catch (e) {
    console.error('[imaginar]', e.message);
    await supabase.from('diseno_imagenes').update({ estado: 'error' }).eq('id', id);
    return res.status(e.noEsEspacio ? 422 : 502).json({ error: e.noEsEspacio ? NO_ES_ESPACIO : ERROR });
  }
}
