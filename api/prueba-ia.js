// TEMPORAL: prueba el diseño con la IA real y el catálogo de ejemplo. No fusionar en main.
import catalogo from './_lib/catalogo-prueba.js';
import fotos from './_lib/fotos-prueba.js';
import { pedirDiseno } from './disenar.js';
import { validarRespuestas, calcular, avisos } from '../src/lib/diseno.js';
export const config = { maxDuration: 60 };
const abuela = { espacio: 'terraza', lugar: { municipio: 'Zaragoza', invierno: 'alguna' }, medidas: { largo: 6, fondo: 3 }, base: ['macetas'], uso: ['comer', 'huerto'], sol: { mira: 'este', sombra: 'nada' }, convive: ['nadie'], tiempo: 'normal', agua: 'si', presupuesto: '400', notas: '' };
const CASOS = {
  abuela,
  foto: abuela,
  gato: { ...abuela, convive: ['gato'], presupuesto: '150', tiempo: 'poco' },
  jardin: { ...abuela, espacio: 'jardin', lugar: { municipio: 'Pamplona', invierno: 'hiela' }, medidas: { largo: 10, fondo: 8 }, base: ['cesped_natural', 'grava', 'macetas'], uso: ['jugar', 'mirar'], sol: { mira: 'sur', sombra: 'algo' }, convive: ['ninos'], presupuesto: 'libre' },
  balcon: { ...abuela, espacio: 'balcon', medidas: { largo: 3, fondo: 1.2 }, base: ['cesped_artificial', 'vertical'], uso: ['mirar', 'intimidad'], sol: { mira: 'norte', sombra: 'nada' }, presupuesto: '400' },
};
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'production') return res.status(404).end();
  const t = Date.now();
  try {
    const r = validarRespuestas(CASOS[req.query.caso]);
    const x = await pedirDiseno(r, req.query.caso === 'foto' ? fotos : [], catalogo, process.env.ANTHROPIC_API_KEY);
    res.status(200).json({ ms: Date.now() - t, r, x, cuentas: x.propuestas.map((p) => { const c = calcular(p, catalogo.productos, catalogo.especies); return { tipo: p.tipo, total: c.total, macetas: c.macetas, peso: c.peso, faltan: c.faltan, aparte: c.aparte, avisos: avisos(p, r, c) }; }) });
  } catch (e) { res.status(200).json({ ms: Date.now() - t, error: e.message }); }
}
