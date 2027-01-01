// Notificaciones push: claves, envío y limpieza de móviles que ya no existen. Lo usan la pasada diaria y el servicio de jardinería.
import * as webpush from 'web-push';

const WEB = 'https://selvagarden.vercel.app';
export const leer = async (consulta) => { const { data, error } = await consulta; if (error) throw new Error(error.message); return data || []; };

/** La pareja de claves. Si no existe, se crea aquí mismo y se guarda donde solo llega el servidor. */
export async function claves(db, crear = webpush.generateVAPIDKeys) {
  const mirar = () => leer(db.from('claves_servidor').select('publica, privada').eq('nombre', 'avisos'));
  let [k] = await mirar(); if (k) return k;
  const nueva = crear();
  await db.from('claves_servidor').insert({ nombre: 'avisos', publica: nueva.publicKey, privada: nueva.privateKey }); // si otro la ha creado a la vez, vale la suya
  [k] = await mirar(); if (!k) throw new Error('no se han podido crear las claves'); return k;
}

export const mandar = (movil, texto, k) => webpush.sendNotification({ endpoint: movil.endpoint, keys: { p256dh: movil.p256dh, auth: movil.auth_key } }, JSON.stringify(texto),
  { vapidDetails: { subject: WEB, publicKey: k.publica, privateKey: k.privada }, TTL: 12 * 3600, urgency: 'normal', topic: texto.tag || 'hoy', timeout: 8000 });

export const borrar = async (db, ids) => { for (let i = 0; i < ids.length; i += 100) await db.from('push_subscriptions').delete().in('id', ids.slice(i, i + 100)); };
/** Manda a todos los móviles de una persona. Los que ya no existen se borran. */
export async function avisar(db, moviles, texto, k, enviar, perdidosDespues) {
  const r = await Promise.allSettled(moviles.map((m) => enviar(m, texto, k)));
  const perdidos = moviles.filter((_, i) => [404, 410].includes(r[i].reason?.statusCode)).map((m) => m.id);
  if (perdidosDespues) perdidosDespues.push(...perdidos); else await borrar(db, perdidos);
  r.filter((x) => x.reason && ![404, 410].includes(x.reason.statusCode)).forEach((x) => console.error('[avisos] envío:', x.reason.statusCode || x.reason.message));
  return r.filter((x) => x.status === 'fulfilled').length;
}

/** Avisa a una persona en todos sus móviles. Nunca rompe lo que se estaba haciendo. Devuelve a cuántos ha llegado. */
export async function avisarA(db, customerId, texto, enviar = mandar) {
  try {
    const moviles = await leer(db.from('push_subscriptions').select('id, endpoint, p256dh, auth_key').eq('customer_id', customerId)); if (!moviles.length) return 0;
    return await avisar(db, moviles, texto, await claves(db), enviar);
  } catch (e) { console.error('[push]', e.message); return 0; }
}
