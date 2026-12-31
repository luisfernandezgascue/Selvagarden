// Notificaciones push. GET: la pasada diaria (la llama Vercel a las 9:00 de Madrid). POST: la app pide la clave pública o un aviso de prueba.
import { createClient } from '@supabase/supabase-js';
import * as webpush from 'web-push';
import { hoyISO, tareasDeHoy } from '../src/lib/cuidados.js';
import { AVISO_PRUEBA, textoAviso } from '../src/lib/aviso-texto.js';
import { clienteSquare } from './_lib/square.js';
import { repasarNiveles } from './_lib/niveles-dia.js';

export const config = { maxDuration: 60 };
const TANDA = 500;
const WEB = 'https://selvagarden.vercel.app';
const conectar = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
const POR_PAGINA = 1000; // Supabase no da más de mil filas por consulta
const todas = async (pedir) => { const r = []; for (let d = 0; ; d += POR_PAGINA) { const x = await leer(pedir().order('id').range(d, d + POR_PAGINA - 1)); r.push(...x); if (x.length < POR_PAGINA) return r; } };
const leer = async (consulta) => { const { data, error } = await consulta; if (error) throw new Error(error.message); return data || []; };

/** La pareja de claves. Si no existe, se crea aquí mismo y se guarda donde solo llega el servidor. */
async function claves(db, crear = webpush.generateVAPIDKeys) {
  const mirar = () => leer(db.from('claves_servidor').select('publica, privada').eq('nombre', 'avisos'));
  let [k] = await mirar(); if (k) return k;
  const nueva = crear();
  await db.from('claves_servidor').insert({ nombre: 'avisos', publica: nueva.publicKey, privada: nueva.privateKey }); // si otro la ha creado a la vez, vale la suya
  [k] = await mirar(); if (!k) throw new Error('no se han podido crear las claves'); return k;
}

const mandar = (movil, texto, k) => webpush.sendNotification({ endpoint: movil.endpoint, keys: { p256dh: movil.p256dh, auth: movil.auth_key } }, JSON.stringify(texto),
  { vapidDetails: { subject: WEB, publicKey: k.publica, privateKey: k.privada }, TTL: 12 * 3600, urgency: 'normal', topic: 'hoy', timeout: 8000 });

const borrar = async (db, ids) => { for (let i = 0; i < ids.length; i += 100) await db.from('push_subscriptions').delete().in('id', ids.slice(i, i + 100)); };
/** Manda a todos los móviles de una persona. Los que ya no existen se borran. */
async function avisar(db, moviles, texto, k, enviar, perdidosDespues) {
  const r = await Promise.allSettled(moviles.map((m) => enviar(m, texto, k)));
  const perdidos = moviles.filter((_, i) => [404, 410].includes(r[i].reason?.statusCode)).map((m) => m.id);
  if (perdidosDespues) perdidosDespues.push(...perdidos); else await borrar(db, perdidos);
  r.filter((x) => x.reason && ![404, 410].includes(x.reason.statusCode)).forEach((x) => console.error('[avisos] envío:', x.reason.statusCode || x.reason.message));
  return r.filter((x) => x.status === 'fulfilled').length;
}

async function pasada(db, enviar, ahora) {
  const hoy = hoyISO(ahora); const total = { personas: 0, avisadas: 0, moviles: 0 }; const perdidos = [];
  const especies = await leer(db.from('especies').select('*')); let k = null;
  for (let desde = 0; ;) { // de 500 en 500 móviles, sin partir a nadie entre dos tandas
    let moviles = await leer(db.from('push_subscriptions').select('id, customer_id, endpoint, p256dh, auth_key').order('customer_id').order('id').range(desde, desde + TANDA - 1));
    const quedan = moviles.length === TANDA; if (quedan) moviles = moviles.filter((m) => m.customer_id !== moviles.at(-1).customer_id);
    desde += moviles.length;
    const ids = [...new Set(moviles.map((m) => m.customer_id))]; if (!ids.length) break;
    // Las plantas son de la casa: quien la comparte recibe lo que toca en toda ella, venga de quien venga.
    const viven = await leer(db.from('casa_miembros').select('customer_id, casa_id').in('customer_id', ids)); const suCasa = [...new Set(viven.map((v) => v.casa_id))];
    const [clientes, casas, plantas, zonas] = await Promise.all([
      leer(db.from('customers').select('id, codigo_postal').in('id', ids)), leer(db.from('casas').select('id, codigo_postal').in('id', suCasa)),
      todas(() => db.from('plantas_cliente').select('*').in('casa_id', suCasa).is('baja_el', null)), todas(() => db.from('zonas_cliente').select('*').in('casa_id', suCasa)),
    ]);
    for (const id of ids) {
      total.personas++;
      const suyo = (x) => x.customer_id === id; const casa = viven.find(suyo)?.casa_id; const deCasa = (x) => x.casa_id === casa;
      const cp = casas.find((k) => k.id === casa)?.codigo_postal || clientes.find((c) => c.id === id)?.codigo_postal;
      const texto = textoAviso(tareasDeHoy({ plantas: plantas.filter(deCasa), zonas: zonas.filter(deCasa), especies, cp, hoy }).filter((t) => t.tipo !== 'sitio'));
      if (!texto) continue;
      const { data: toca, error } = await db.rpc('reservar_aviso', { cliente: id, hoy });
      if (error) { console.error('[avisos] reservar:', error.message); continue; }
      if (!toca) continue;
      k ||= await claves(db); const n = await avisar(db, moviles.filter(suyo), texto, k, enviar, perdidos);
      if (n) total.avisadas++; total.moviles += n;
    }
    if (!quedan) break;
  }
  await borrar(db, perdidos); // al final, para no mover las tandas
  return total;
}

export function crearAvisos({ db: abrir = conectar, enviar = mandar, ahora = () => new Date() } = {}) {
  return async function handler(req, res) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) { console.error('[avisos] falta configuración'); return res.status(500).json({ error: 'No disponible' }); }
    const db = abrir();
    try {
      if (req.method === 'GET') {
        const { CRON_SECRET, VERCEL_ENV } = process.env;
        if (CRON_SECRET && req.headers?.authorization !== `Bearer ${CRON_SECRET}`) return res.status(401).json({ error: 'No autorizado' });
        if (VERCEL_ENV && VERCEL_ENV !== 'production') return res.status(200).json({ saltada: 'versión de prueba' });
        // Aunque alguien llame a esta dirección, nadie recibe más de un aviso al día ni fuera de horas.
        const hora = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Madrid' }).format(ahora()));
        if (hora < 9 || hora >= 21) return res.status(200).json({ saltada: 'fuera de horas' });
        const niveles = await repasarNiveles(db, process.env.SQUARE_ACCESS_TOKEN ? clienteSquare(process.env.SQUARE_ACCESS_TOKEN) : null);
        const r = await pasada(db, enviar, ahora()); console.log('[avisos]', JSON.stringify({ ...r, niveles })); return res.status(200).json({ ok: true });
      }
      if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
      const token = /^Bearer (.+)$/.exec(req.headers?.authorization || '')?.[1];
      const { data } = token ? await db.auth.getUser(token) : {}; const user = data?.user;
      if (!user) return res.status(401).json({ error: 'Entra con tu cuenta.' });
      if (req.body?.accion === 'clave') return res.status(200).json({ clave: (await claves(db)).publica });
      if (req.body?.accion === 'prueba') {
        const { data: cliente, error } = await db.rpc('reservar_prueba', { quien: user.id });
        if (error) throw new Error(error.message);
        if (!cliente) return res.status(429).json({ error: 'Espera unos segundos y prueba otra vez.' });
        const moviles = await leer(db.from('push_subscriptions').select('id, endpoint, p256dh, auth_key').eq('customer_id', cliente));
        return res.status(200).json({ enviados: moviles.length ? await avisar(db, moviles, AVISO_PRUEBA, await claves(db), enviar) : 0 });
      }
      return res.status(400).json({ error: 'No sé qué hacer con eso.' });
    } catch (e) { console.error('[avisos]', e.message); return res.status(502).json({ error: 'Ahora mismo no se puede. Prueba en unos minutos.' }); }
  };
}
export default crearAvisos();
