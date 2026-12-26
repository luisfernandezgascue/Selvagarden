// Square avisa aquí de cada cobro de la caja, y otra vez con cada devolución.
import { createClient } from '@supabase/supabase-js';
import { clienteSquare } from './_lib/square.js';
import { firmaValida, registrarCobro } from './_lib/venta-square.js';

export const config = { maxDuration: 30, api: { bodyParser: false } };

/** El contenido tal como llega: la firma se calcula sobre él, no sobre una copia. */
async function leerContenido(req) {
  const trozos = [];
  for await (const t of req) trozos.push(typeof t === 'string' ? Buffer.from(t) : t);
  return trozos.length ? Buffer.concat(trozos).toString('utf8') : JSON.stringify(req.body ?? '');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY, SQUARE_ACCESS_TOKEN, SQUARE_WEBHOOK_SIGNATURE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !SQUARE_ACCESS_TOKEN || !SQUARE_WEBHOOK_SIGNATURE_KEY) {
    console.error('[pos-webhook] falta configuración');
    return res.status(500).json({ error: 'Falta configuración del servidor' });
  }
  const contenido = await leerContenido(req);
  const url = `https://${req.headers.host}/api/pos-webhook`;
  if (!firmaValida({ contenido, firma: req.headers['x-square-hmacsha256-signature'], url, clave: SQUARE_WEBHOOK_SIGNATURE_KEY })) {
    console.error('[pos-webhook] firma no válida');
    return res.status(401).json({ error: 'Firma no válida' });
  }
  try {
    const r = await registrarCobro({
      aviso: JSON.parse(contenido),
      supabase: createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } }),
      sq: clienteSquare(SQUARE_ACCESS_TOKEN),
    });
    console.log('[pos-webhook]', JSON.stringify({ nuevo: r.nuevo, omitido: r.omitido, pedido: r.pedido, devolucion: r.devolucion }));
    return res.status(200).json({ ok: true, ...(r.omitido ? { omitido: r.omitido } : { nuevo: r.nuevo }) });
  } catch (e) {
    console.error('[pos-webhook]', e.message);
    return res.status(500).json({ error: 'No se ha podido guardar' }); // con un error, Square lo reintenta
  }
}
