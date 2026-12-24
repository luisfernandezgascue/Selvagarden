// El generador de imágenes, por la pasarela de Vercel: se identifica sola, sin otra clave.
import sharp from 'sharp';
import { coste } from './gasto.js';

export const MODELO_IMAGEN = process.env.IMAGEN_MODELO || 'microsoft/mai-image-2.7-flash';

/** Edita una foto según el texto. Devuelve un JPEG y lo que ha costado. */
export async function crearImagen(texto, foto, token) {
  const res = await fetch('https://ai-gateway.vercel.sh/v1/images/edits', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(90_000),
    body: JSON.stringify({ model: MODELO_IMAGEN, prompt: texto, images: [{ image_url: `data:image/jpeg;base64,${foto}` }] }),
  });
  const data = await res.json().catch(() => ({}));
  const base64 = data.data?.[0]?.b64_json;
  if (!res.ok || !base64) {
    const e = new Error(`Imagen ${res.status}: ${data.error?.type || ''} ${data.error?.message || 'sin imagen'}`);
    e.foto = res.status === 400 || res.status === 422; // la ha rechazado el filtro o no se entiende
    throw e;
  }
  return { datos: await sharp(Buffer.from(base64, 'base64')).jpeg({ quality: 82, mozjpeg: true }).toBuffer(), coste: coste(MODELO_IMAGEN, data.usage) }; // llega en PNG de casi 2 MB
}
