// TEMPORAL: compara modelos de edición de imagen. No fusionar en main.
import fotos from './_lib/fotos-prueba.js';
export const config = { maxDuration: 200 };
const EDITA = `Edit this picture of a terrace so its owner can see a planting design in place. Keep exactly the same camera position, framing, floor, railing, buildings, table, chairs and tree. Do not add people or text.
Add only, at true scale (terrace 6 m wide, 3 m deep): against the railing on the inside, 2 rectangular planters of matte anthracite powder-coated steel, each 100 cm long, 25 cm deep and 25 cm high, planted with lavender, rosemary and trailing thyme. Photorealistic plants, matching perspective and shadows.`;
const LISTA = ['openai/gpt-image-1-mini', 'openai/gpt-image-2', 'openai/gpt-image-2.6-flare', 'bfl/flux-3-image-klein', 'bfl/flux-3.1-image', 'meta/muse-image-2.0', 'spacexai/grok-imagine-image-2.0', 'minimax/minimax-h3-image', 'microsoft/mai-image-2.7-flash'];
async function editar(token, model) {
  const t = Date.now();
  try {
    const res = await fetch('https://ai-gateway.vercel.sh/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(150000),
      body: JSON.stringify({ model, prompt: EDITA, images: [{ image_url: `data:image/jpeg;base64,${fotos[0]}` }] }) });
    const d = await res.json().catch(() => ({})); const img = d.data?.[0]?.b64_json;
    return { model, status: res.status, ms: Date.now() - t, error: d.error?.message?.slice(0, 130), usage: d.usage, kb: Math.round((img || '').length / 1024), img };
  } catch (e) { return { model, ms: Date.now() - t, error: e.message }; }
}
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'production') return res.status(404).end();
  const token = req.headers['x-vercel-oidc-token'] || '';
  if (req.query.uno) return res.status(200).json(await editar(token, String(req.query.uno)));
  res.status(200).json((await Promise.all(LISTA.map((m) => editar(token, m)))).map((x) => ({ ...x, img: undefined })));
}
