// TEMPORAL: el diagnóstico real con fotos públicas fijas. No toca la base de datos. No fusionar en main.
import sharp from 'sharp';
import { OPC } from './diagnose.js';
import { preguntar } from './_lib/ia-foto.js';
export const config = { maxDuration: 60 };
const W = 'https://commons.wikimedia.org/wiki/Special:FilePath/';
const CASOS = {
  potos: 'https://www.guide-to-houseplants.com/images/golden-pothos.jpg',
  geranio: 'https://images.pexels.com/photos/39625276/pexels-photo-39625276.jpeg?auto=compress&cs=tinysrgb&w=1200',
  oidio: `${W}Powdery_mildew.JPG?width=1200`,
  cochinilla: `${W}Mealybugs_of_flower_stem,_Yogyakarta,_2014-10-31.jpg?width=1200`,
  clorosis: `${W}Chlorosis.jpg?width=1200`,
  mustia: `${W}Wilted_plant.jpg?width=1200`,
  noplanta: `${W}Cat03.jpg?width=1200`,
};
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'production') return res.status(404).end();
  const url = CASOS[req.query.caso]; if (!url) return res.status(404).json({ casos: Object.keys(CASOS) });
  const t = Date.now();
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'SelvaGardenPrueba/1.0' } }); if (!r.ok) throw new Error(`foto ${r.status}`);
    const foto = (await sharp(Buffer.from(await r.arrayBuffer())).resize(1200, 1200, { fit: 'inside', withoutEnlargement: true }).jpeg().toBuffer()).toString('base64');
    const x = await preguntar({ system: OPC.system, pregunta: OPC.pregunta, foto, tipo: 'image/jpeg' });
    res.status(200).json({ ms: Date.now() - t, coste: x.coste, crudo: x.texto.split('\n').slice(-1)[0], ...OPC.leer(x.texto) });
  } catch (e) { res.status(200).json({ ms: Date.now() - t, error: e.message }); }
}
