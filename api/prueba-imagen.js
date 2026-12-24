// TEMPORAL: prueba de imágenes con Vercel AI Gateway. No fusionar en main.
export const config = { maxDuration: 120 };
const URL_ = 'https://ai-gateway.vercel.sh/v1/chat/completions';
async function pedir(token, model, content) {
  const t = Date.now();
  const res = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, modalities: ['text', 'image'], stream: false, messages: [{ role: 'user', content }] }) });
  const data = await res.json().catch(() => ({}));
  const m = data.choices?.[0]?.message;
  return { status: res.status, ms: Date.now() - t, error: data.error, texto: m?.content?.slice?.(0, 300), usage: data.usage, img: m?.images?.[0]?.image_url?.url };
}
const BASE = 'Realistic smartphone photo, taken from the doorway, of an ordinary slightly neglected apartment terrace in Zaragoza, Spain. About 6 m wide and 3 m deep. Terracotta floor tiles, plain black metal railing at the far side, cream rendered side walls, neighbouring brick apartment buildings behind, soft morning sun from the front. In the middle an old white round plastic table with two white plastic chairs. No plants at all. Nobody in the photo. Landscape 4:3.';
const EDITA = `Edit this photo of a real terrace so the customer can see a planting design in place.
Keep exactly the same camera position, framing, walls, floor, railing, buildings, table and chairs, and light. Do not move or remove anything that is already there. Do not add people, text or logos.
Add only this, at true scale (the terrace is 6 m wide and 3 m deep):
- Along the railing, against it on the inside: 2 rectangular planters of matte anthracite powder-coated steel with clean straight edges, each 100 cm long, 30 cm deep and 50 cm high, each planted with 3 lavender, 2 rosemary and trailing thyme at the edge.
- In the two far corners: 1 square planter each, same anthracite steel, 50 x 50 x 50 cm, with one young lemon tree about 120 cm tall.
- Against the house side, near the camera at the left: 2 terracotta pots, 17 cm across, with mint and basil.
A thin warm white LED strip runs along the bottom edge of the anthracite planters, barely visible in daylight.
Plants look healthy, one season after planting, not overgrown. Photorealistic, matching shadows and perspective.`;
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'production') return res.status(404).end();
  const token = req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN || '';
  const model = String(req.query.m || 'google/gemini-nano-banana-3');
  const base = await pedir(token, model, BASE);
  if (!base.img) return res.status(200).json({ hayToken: !!token, base });
  const despues = await pedir(token, model, [{ type: 'text', text: EDITA }, { type: 'image_url', image_url: { url: base.img } }]);
  const corto = (x) => ({ ...x, img: undefined, kb: Math.round((x.img || '').length / 1024), tipo: (x.img || '').slice(0, 24) });
  res.status(200).json({ base: corto(base), despues: corto(despues), a: base.img, b: despues.img });
}
