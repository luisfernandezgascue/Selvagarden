// «Así quedaría»: el diseño puesto en las fotos del cliente. Todas juntas, para repartir las macetas por el espacio entero.
// Las fotos se usan y no se guardan; las imágenes creadas quedan en la carpeta privada del cliente.
import { createClient } from '@supabase/supabase-js';
import { administrador } from './_lib/admin.js';
import { leerGasto, avisarGasto } from './_lib/gasto.js';
import { inventario, planificar, maqueta, pedido, comprobar, muestrario, seVen } from './_lib/escena.js';
import { crearImagen, MODELO_IMAGEN } from './_lib/imagen.js';
import { leerCatalogoDiseno } from '../src/lib/diseno-datos.js';
import { huella, IMAGENES_POR_DISENO, MAX_FOTOS } from '../src/lib/diseno.js';

export const config = { maxDuration: 300 };

const POR_DISENO = Number(process.env.IMAGENES_POR_DISENO) || IMAGENES_POR_DISENO;
const AL_DIA = Number(process.env.IMAGENES_AL_DIA) || 100; // tope de gasto de toda la tienda
const ERROR = 'Ahora mismo no podemos crear la imagen. No se ha gastado: inténtalo de nuevo en un rato.';
const FOTO_NO = 'Esta foto no se puede usar. Prueba con otra de tu espacio, mejor sin personas.';
const NO_SE_VE = 'Desde este ángulo no se vería ninguna maceta. Prueba con una foto más general.';
const FOTO_MAX = 1_600_000;
const INTENTOS = 2;

/** Una foto: dibuja la maqueta, la convierte en foto y la compara con la lista. Si falla, repite una vez y se queda con la mejor. */
export async function hacerFoto({ foto, sitio, inv, p, r, noche, token, muestras }) {
  const guia = await maqueta(foto, inv, sitio.recipientes);
  let mejor = null; let gastado = 0; let correccion = '';
  for (let k = 0; k < INTENTOS; k++) {
    let img;
    try { img = await crearImagen(pedido(p, r, inv, sitio.recipientes, sitio.existentes, noche, correccion, muestras?.skus), muestras ? [guia, muestras.hoja] : guia, token); } catch (e) { if (mejor) break; throw e; }
    gastado += img.coste;
    const v = await comprobar(foto, img.datos.toString('base64'), inv, sitio.recipientes, p.suelo, noche).catch((e) => { console.error('[imaginar] comprobar:', e.message); return { fallos: 0, coste: 0 }; });
    gastado += v.coste;
    if (!mejor || v.fallos < mejor.fallos) mejor = { datos: img.datos, fallos: v.fallos, detalle: v };
    if (v.fallos < 1) break;
    correccion = v.correccion;
  }
  return { ...mejor, coste: gastado };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY, ANTHROPIC_API_KEY } = process.env;
  const pasarela = req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !ANTHROPIC_API_KEY || !pasarela) return res.status(500).json({ error: ERROR });
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

  const token = /^Bearer (.+)$/.exec(req.headers?.authorization || '')?.[1];
  const { data: sesion } = token ? await supabase.auth.getUser(token) : { data: null };
  const { data: cliente } = sesion?.user ? await supabase.from('customers').select('id').eq('auth_id', sesion.user.id).maybeSingle() : { data: null };
  if (!cliente) return res.status(401).json({ error: 'Entra con tu cuenta para ver tu espacio' });

  const { diseno, propuesta, noche, solo } = req.body || {}; const fotos = (Array.isArray(req.body?.fotos) ? req.body.fotos : []).slice(0, MAX_FOTOS);
  if (!fotos.length || fotos.some((f) => typeof f !== 'string' || f.length > FOTO_MAX || !/^[A-Za-z0-9+/]+=*$/.test(f))) return res.status(400).json({ error: 'No se ha podido leer alguna foto. Prueba con otra.' });
  // Se miran todas las fotos para repartir bien, pero se puede pedir que se rehagan solo algunas.
  const cuales = fotos.map((_, i) => i).filter((i) => !Array.isArray(solo) || solo.includes(i));
  if (!cuales.length || !/^[0-9a-f-]{36}$/i.test(diseno || '')) return res.status(400).json({ error: ERROR });

  // El diseño sale siempre de la base de datos y tiene que ser suyo: del móvil solo llega cuál es.
  const { data: d } = await supabase.from('disenos').select('id, respuestas, resultado').eq('id', diseno).eq('customer_id', cliente.id).eq('estado', 'lista').maybeSingle();
  const p = d?.resultado?.propuestas?.find((x) => x.tipo === propuesta);
  if (!p) return res.status(404).json({ error: 'No encontramos ese diseño.' });

  const hoy = new Date(); hoy.setUTCHours(0, 0, 0, 0); const reciente = new Date(Date.now() - 300_000).toISOString();
  const cuentan = `estado.eq.lista,and(estado.eq.en_curso,created_at.gte.${reciente})`; // las que fallan no cuentan
  const [suyas, todas, admin, gasto] = await Promise.all([
    supabase.from('diseno_imagenes').select('id', { count: 'exact', head: true }).eq('diseno_id', d.id).or(cuentan),
    supabase.from('diseno_imagenes').select('id', { count: 'exact', head: true }).gte('created_at', hoy.toISOString()).or(cuentan),
    administrador(req, supabase),
    leerGasto(supabase).catch((e) => ({ error: e })),
  ]);
  const fallo = suyas.error || todas.error || gasto.error;
  if (fallo) { console.error('[imaginar] límite:', fallo.message); return res.status(500).json({ error: ERROR }); }
  if (!admin && suyas.count + cuales.length > POR_DISENO) return res.status(429).json({ error: suyas.count >= POR_DISENO ? `Este diseño ya tiene sus ${POR_DISENO} imágenes.` : `A este diseño le quedan ${POR_DISENO - suyas.count} de sus ${POR_DISENO} imágenes. Quita alguna foto.` });
  if (gasto.lleno) return res.status(429).json({ error: 'Ahora mismo no podemos crear más imágenes. Tu diseño sigue guardado.' });
  if (todas.count + cuales.length > AL_DIA) { console.error('[imaginar] tope diario alcanzado'); return res.status(429).json({ error: 'Hoy ya no podemos crear más imágenes. Vuelve mañana: tu diseño está guardado.' }); }

  // Una fila por foto desde el principio: la app las va mirando y enseña cada una en cuanto está.
  const { data: filas, error: e1 } = await supabase.from('diseno_imagenes')
    .insert(cuales.map((foto) => ({ diseno_id: d.id, customer_id: cliente.id, propuesta, foto, noche: !!noche, huella: huella(p), modelo: MODELO_IMAGEN })))
    .select('id, propuesta, foto, noche, huella, created_at');
  if (e1) { console.error('[imaginar] guardar:', e1.message); return res.status(500).json({ error: ERROR }); }
  const fila = (i) => filas.find((x) => x.foto === i); const anotar = (id, x) => supabase.from('diseno_imagenes').update(x).eq('id', id);
  try {
    const inv = inventario(p, await leerCatalogoDiseno(supabase));
    const [plan, muestras] = await Promise.all([planificar(inv, d.respuestas, p, fotos), muestrario(inv)]);
    const salen = await Promise.all(cuales.map(async (i) => {
      const foto = fotos[i]; const f = fila(i); const sitio = plan.fotos[i]; const parte = plan.coste / cuales.length;
      try {
        if (!sitio.es_espacio) throw Object.assign(new Error('no es un espacio'), { aviso: FOTO_NO });
        if (!sitio.recipientes.length && !p.suelo) throw Object.assign(new Error('no se ve nada'), { aviso: NO_SE_VE });
        const img = await hacerFoto({ foto, sitio, inv, p, r: d.respuestas, noche: !!noche, token: pasarela, muestras });
        if (img.fallos >= 1) console.warn('[imaginar] no cuadra del todo:', JSON.stringify(img.detalle));
        const ruta = `${cliente.id}/${d.id}/${f.id}.jpg`;
        const { error: e2 } = await supabase.storage.from('disenos').upload(ruta, img.datos, { contentType: 'image/jpeg', cacheControl: '31536000' });
        if (e2) throw new Error(e2.message);
        const { error: e3 } = await anotar(f.id, { estado: 'lista', ruta, se_ven: seVen(inv, sitio.recipientes), coste: Math.round((img.coste + parte) * 1e6) / 1e6 });
        if (e3) throw new Error(e3.message);
        return { ...f, ruta, se_ven: seVen(inv, sitio.recipientes) };
      } catch (e) {
        console.error('[imaginar]', i, e.message);
        await anotar(f.id, { estado: 'error', coste: parte });
        return { ...f, error: e.aviso || (e.foto ? FOTO_NO : ERROR) };
      }
    }));
    await avisarGasto(supabase);
    return res.status(200).json({ imagenes: salen });
  } catch (e) {
    console.error('[imaginar]', e.message);
    await supabase.from('diseno_imagenes').update({ estado: 'error' }).in('id', filas.map((x) => x.id));
    return res.status(502).json({ error: ERROR });
  }
}
