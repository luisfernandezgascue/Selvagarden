// TEMPORAL: comprueba el diagnóstico y el ramo con dos fotos ya públicas de la tienda. No fusionar en main.
import diagnose from './diagnose.js';
import ramo from './ramo-inspiration.js';

export const config = { maxDuration: 60 };

const CDN = 'https://cdn.shopify.com/s/files/1/1107/8683/8860/files/';
const CASOS = {
  planta: [diagnose, CDN + 'albahaca-karolina-kolodziejczak-foqev_6sx6g-unsplash_f24545a1_1000x1500_23e56cdd-dc20-4b97-bda1-21489ca8a90c.jpg'],
  ramo: [ramo, CDN + 'il_570xN.7875638527_pq9k.jpg'],
};

export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'production') return res.status(404).end();
  const caso = CASOS[req.query.caso];
  if (!caso) return res.status(400).json({ error: 'caso=planta o caso=ramo' });
  const foto = await fetch(caso[1]);
  const mimeType = foto.headers.get('content-type');
  const imageBase64 = Buffer.from(await foto.arrayBuffer()).toString('base64');
  const t = Date.now();
  let status = 200;
  const falso = {
    status(c) { status = c; return falso; },
    json(cuerpo) { res.status(200).json({ status, ms: Date.now() - t, mimeType, kb: Math.round(imageBase64.length / 1024), cuerpo }); return falso; },
  };
  await caso[0]({ method: 'POST', body: { imageBase64, mimeType } }, falso);
}
