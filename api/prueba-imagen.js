// TEMPORAL: ver las fotos de producto y probar varias imágenes de entrada. No fusionar en main.
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';
export const config = { maxDuration: 200 };
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'production') return res.status(404).end();
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
  const { data } = await sb.from('producto_etiquetas').select('tipo, estilo, producto:products(sku, imagen_url)').in('tipo', ['maceta', 'jardinera', 'planta']);
  const urls = new Map(); for (const x of data) if (x.producto.imagen_url) urls.set(x.producto.imagen_url, [...(urls.get(x.producto.imagen_url) || []), x.producto.sku]);
  const out = await Promise.all([...urls].map(async ([u, skus]) => {
    try { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) }); if (!r.ok) return { u, skus, error: r.status };
      return { u, skus, img: (await sharp(Buffer.from(await r.arrayBuffer())).resize(260, 260, { fit: 'inside' }).flatten({ background: '#fff' }).jpeg({ quality: 70 }).toBuffer()).toString('base64') }; } catch (e) { return { u, skus, error: e.message }; }
  }));
  res.status(200).json(out);
}
