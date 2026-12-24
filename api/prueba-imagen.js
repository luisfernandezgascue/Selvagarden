// TEMPORAL: circuito nuevo de imágenes sobre terrazas generadas. No fusionar en main.
import sharp from 'sharp';
import catalogo from './_lib/catalogo-prueba.js';
import { inventario, planificar, maqueta, pedido, comprobar, muestrario } from './_lib/escena.js';
import { crearImagen } from './_lib/imagen.js';
import { sanearPropuesta, especiesPosibles, validarRespuestas } from '../src/lib/diseno.js';
export const config = { maxDuration: 280 };
const COMUN = 'Ordinary amateur smartphone photo, no filters, realistic. A long narrow covered terrace of an apartment on a high floor in Zaragoza, Spain: 9 m long and 2.2 m wide, white slatted ceiling, brown awning, cream parapet one metre high with a wide pink granite ledge and a grey metal handrail, reddish tile floor, brick apartment blocks opposite, morning light. ';
const BASES = { a: COMUN + 'Taken from one end looking along its length: a tall beige wardrobe on the left, a small black rattan sofa and two armchairs with a low table at the far end, three small succulents in terracotta pots on the ledge. Empty floor. Nobody.', b: COMUN + 'Taken from the opposite end looking back: sliding glass door of the living room on the right wall, a folded clothes airer leaning on the left, empty tiled floor, no plants. Nobody.' };
const r = validarRespuestas({ espacio: 'terraza', lugar: { municipio: 'Zaragoza', invierno: 'nunca' }, medidas: { largo: 9, fondo: 2.2 }, base: ['macetas', 'cesped_artificial'], uso: ['comer', 'mirar'], sol: { mira: 'este', sombra: 'algo' }, convive: ['nadie'], tiempo: 'normal', agua: 'no', presupuesto: 'libre', notas: '' });
const c = (zona, tamano, repeticiones, plantas, estilo) => ({ zona, tamano, repeticiones, ...(estilo ? { estilo } : {}), plantas: plantas.map(([especie, unidades]) => ({ especie, unidades })) });
const D = {
  luis: { tipo: 'todo_el_ano', estilo: 'diseno', suelo: { tipo: 'cesped_artificial', m2: 18 }, conjuntos: [c('esquinas', 'grande', 2, [['hortensia', 1], ['helecho', 1]]), c('borde', 'mediana', 3, [['heuchera', 3]]), c('casa', 'mediana', 1, [['menta', 3]]), c('laterales', 'mediana', 2, [['helecho', 1]])] },
  herstera: { tipo: 'vivir', estilo: 'metal', luz: true, suelo: null, conjuntos: [c('borde', 'jardinera', 3, [['lavanda', 2], ['romero', 2]]), c('esquinas', 'grande', 1, [['laurel', 1]]), c('casa', 'pequena', 2, [['menta', 1]], 'barro')] },
};
const V = { '4-LU-4003': ['cream-white cylindrical pot, softly rounded at the base, with a fine brushed texture', '#EFE9DC'], '4-LU-4004': ['off-white, smooth, rounded bowl-shaped pot', '#F1EEE8'], '4-LU-4002': ['round tapered pot in light terracotta with a thick rim', '#CFA98A'], '4-BA-4010-TE-P17': ['light terracotta barrel-shaped pot with faint whitish bands', '#D3A67E'] };
for (const x of catalogo.productos) { const k = Object.keys(V).find((y) => x.sku.startsWith(y)); if (k) { [x.visual, x.tono] = V[k]; } }
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'production') return res.status(404).end();
  const token = req.headers['x-vercel-oidc-token'] || ''; const t = Date.now(); const t2 = () => Date.now() - t; const b64 = (b) => (Buffer.isBuffer(b) ? b : Buffer.from(b, 'base64')); const chica = async (b) => (await sharp(b64(b)).resize(900).jpeg({ quality: 72 }).toBuffer()).toString('base64');
  try {
    const p = D[req.query.d || 'luis']; const noche = req.query.noche === '1';
    const bases = await Promise.all((req.query.f || 'ab').split('').map(async (k) => { const g = await fetch('https://ai-gateway.vercel.sh/v1/images/generations', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'microsoft/mai-image-2.7-flash', prompt: BASES[k], size: '1184x880' }) }); const d = await g.json(); return (await sharp(b64(d.data[0].b64_json)).jpeg({ quality: 88 }).toBuffer()).toString('base64'); }));
    const tb = t2(); const inv = inventario(p, catalogo); const mu = req.query.mu === '0' ? null : await muestrario(inv); const plan = await planificar(inv, r, p, bases); const tp = t2();
    const fotos = await Promise.all(bases.map(async (b, i) => {
      const f = plan.fotos[i]; const m = await maqueta(b, inv, f.recipientes); const intentos = []; let corr = '';
      for (let k = 0; k < 2; k++) { const img = await crearImagen(pedido(p, r, inv, f.recipientes, f.existentes, noche, corr, mu?.skus), mu ? [m, mu.hoja] : m, token); const v = await comprobar(b, img.datos.toString('base64'), inv, f.recipientes, p.suelo); intentos.push({ v, coste: img.coste + v.coste, ms: t2(), img: await chica(img.datos) }); if (v.fallos < 1) break; corr = v.correccion; }
      return { antes: await chica(b), maqueta: await chica(m), f, intentos };
    }));
    res.status(200).json({ ms: { bases: tb, plan: tp - tb, total: t2() }, inv: inv.map((x) => `${x.id} ${x.aspecto} ${x.ancho}x${x.alto}`), costePlan: plan.coste, mu: mu && { skus: mu.skus, hoja: mu.hoja }, fotos });
  } catch (e) { res.status(200).json({ ms: t2(), error: e.message, pila: e.stack?.slice(0, 400) }); }
}
