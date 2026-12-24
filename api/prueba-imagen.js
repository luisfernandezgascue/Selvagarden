// TEMPORAL: circuito real de imágenes con una terraza generada. No fusionar en main.
import catalogo from './_lib/catalogo-prueba.js';
import { crearImagen } from './imaginar.js';
import { describirEscena } from './_lib/escena.js';
import { pedirDiseno } from './disenar.js';
import { validarRespuestas, calcular, sanearPropuesta, especiesPosibles } from '../src/lib/diseno.js';
export const config = { maxDuration: 200 };
const BASE = 'Ordinary amateur smartphone photo taken from the doorway of a slightly neglected apartment terrace in Zaragoza, Spain, about 6 m wide and 3 m deep. Worn terracotta floor tiles, plain black metal railing at the far side, cream rendered side walls, neighbouring brick apartment buildings behind, soft morning sun. In the middle an old white round plastic table with two white plastic chairs. No plants at all, nobody in the photo. Realistic, no filters.';
const r = validarRespuestas({ espacio: 'terraza', lugar: { municipio: 'Zaragoza', invierno: 'alguna' }, medidas: { largo: 6, fondo: 3 }, base: ['macetas'], uso: ['comer', 'huerto'], sol: { mira: 'este', sombra: 'nada' }, convive: ['nadie'], tiempo: 'normal', agua: 'si', presupuesto: '1000', notas: '' });
const c = (zona, tamano, estilo, repeticiones, plantas) => ({ zona, tamano, estilo, repeticiones, plantas: plantas.map(([especie, unidades]) => ({ especie, unidades })), motivo: '' });
const p = { ...sanearPropuesta({ tipo: 'vivir', titulo: 'x', idea: 'x', estilo: 'metal', conjuntos: [c('borde', 'jardinera', 'metal', 3, [['lavanda', 2], ['romero', 2], ['tomillo', 1]]), c('esquinas', 'grande', 'metal', 1, [['olivo', 1], ['tomillo', 2]]), c('casa', 'pequena', 'barro', 2, [['menta', 1]])], cuidados: [], minutos_semana: 20 }, r, especiesPosibles(r, catalogo.especies, catalogo.productos), catalogo.productos), luz: true };
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'production') return res.status(404).end();
  const token = req.headers['x-vercel-oidc-token'] || ''; const t = Date.now();
  try {
    if (req.query.paso === 'diseno') { const x = await pedirDiseno(r, [], catalogo, process.env.ANTHROPIC_API_KEY); return res.status(200).json({ ms: Date.now() - t, x, cuentas: x.propuestas.map((q) => { const k = calcular(q, catalogo.productos, catalogo.especies); return { tipo: q.tipo, estilo: q.estilo, luz: q.luz, total: k.total, peso: k.peso, faltan: k.faltan, lineas: k.lineas.map((l) => `${l.unidades}× ${l.producto.nombre}`) }; }) }); }
    const g = await fetch('https://ai-gateway.vercel.sh/v1/images/generations', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'microsoft/mai-image-2.7-flash', prompt: BASE, size: '1024x768', output_format: 'jpeg' }) });
    const d = await g.json(); const base = d.data?.[0]?.b64_json; if (!base) return res.status(200).json({ g: g.status, d });
    const [dia, noche] = await Promise.all([false, true].map((n) => crearImagen(describirEscena(p, r, catalogo, n), base, token)));
    res.status(200).json({ ms: Date.now() - t, usage: d.usage, texto: describirEscena(p, r, catalogo, true), total: calcular(p, catalogo.productos, catalogo.especies).total, tipos: [dia.tipo, noche.tipo], base, dia: dia.datos.toString('base64'), noche: noche.datos.toString('base64') });
  } catch (e) { res.status(200).json({ ms: Date.now() - t, error: e.message }); }
}
