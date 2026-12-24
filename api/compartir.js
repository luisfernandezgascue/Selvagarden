// Página pública de un producto compartido (/p/…). La ve cualquiera, sin cuenta, y da la foto,
// el nombre y el precio que enseñan WhatsApp y otras apps al pegar el enlace.
import { createClient } from '@supabase/supabase-js';
import { euros } from '../src/lib/precio.js';
import { nombreProducto, detalleProducto } from '../src/lib/producto.js';
import { esId } from '../src/lib/compartir.js';

const WEB = 'https://selvagarden.vercel.app';
const CAMPOS = 'id, nombre, color, talla, precio_venta, descripcion, imagen_url'; // solo lo que puede ver cualquiera

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function paginaProducto(p) {
  const nombre = p ? nombreProducto(p) : 'Este producto ya no está disponible';
  const detalle = p ? detalleProducto(p) : '';
  const precio = p ? euros(p.precio_venta) : '';
  const foto = /^https:\/\//.test(p?.imagen_url || '') ? p.imagen_url : `${WEB}/brand/SelvaGarden_apilado_claro_1024.png`;
  const resumen = p ? [detalle, precio].filter(Boolean).join(' · ') : 'Plantas, flores y todo para cuidarlas';
  const boton = p ? [`/?producto=${p.id}`, 'Ver en la app'] : ['/', 'Ir a la tienda'];
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(nombre)} · Selva Garden</title>
<meta name="description" content="${esc(resumen)}"><meta name="robots" content="noindex">
<meta property="og:type" content="website"><meta property="og:site_name" content="Selva Garden">
<meta property="og:title" content="${esc(nombre)}"><meta property="og:description" content="${esc(resumen)}">
<meta property="og:image" content="${esc(foto)}">${p ? `<meta property="og:url" content="${WEB}/p/${p.id}">` : ''}
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#F5F0E8">
<link rel="icon" href="/brand/SelvaGarden_favicon_32.png">
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Jost:wght@400;500;600&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}body{background:#F5F0E8;color:#1A1A1A;font-family:Jost,system-ui,sans-serif;min-height:100vh;display:flex;justify-content:center}
main{width:100%;max-width:440px;padding:18px 18px 40px}.logo{display:block;height:64px;margin:0 auto 12px}
.foto{width:100%;aspect-ratio:1/1.05;object-fit:cover;border-radius:16px;background:#EDEBE3;display:block}
h1{font:600 34px/1.1 'Cormorant Garamond',Georgia,serif;margin:20px 0 4px}.detalle{color:#6B5A3A;font-size:15px}
.precio{font:600 30px/1 'Cormorant Garamond',Georgia,serif;color:#2D5A3D;margin:14px 0}.texto{font-size:15px;line-height:1.6;color:#4A4A4A}
.boton{display:block;text-align:center;background:#2D5A3D;color:#fff;text-decoration:none;border-radius:22px;padding:16px;font-size:16px;font-weight:600;margin-top:24px}
</style></head><body><main>
<img class="logo" src="/brand/SelvaGarden_horizontal_claro.svg" alt="Selva Garden">
${p ? `<img class="foto" src="${esc(foto)}" alt="${esc(nombre)}">` : ''}
<h1>${esc(nombre)}</h1>${detalle ? `<p class="detalle">${esc(detalle)}</p>` : ''}${precio ? `<p class="precio">${esc(precio)}</p>` : ''}
${p?.descripcion ? `<p class="texto">${esc(p.descripcion)}</p>` : ''}
<a class="boton" href="${boton[0]}">${boton[1]}</a>
</main></body></html>`;
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).json({ error: 'Método no permitido' });
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = process.env;
  const id = String(req.query.id || '');
  let producto = null;
  if (esId(id) && SUPABASE_URL && SUPABASE_SERVICE_KEY) {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
    const { data, error } = await supabase.from('products').select(CAMPOS).eq('id', id).eq('activo', true).maybeSingle();
    if (error) console.error('[compartir]', error.message);
    producto = data;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', producto ? 'public, s-maxage=300, stale-while-revalidate=600' : 'no-store');
  return res.status(producto ? 200 : 404).send(paginaProducto(producto));
}
