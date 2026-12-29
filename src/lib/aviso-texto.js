import { sinRepetir } from './nombres.js';
// Lo que dice la notificación. Una al día, con todo junto y sin exclamaciones.
const lista = (n) => (n.length <= 1 ? n[0] : n.length > 3 ? `${n.slice(0, 2).join(', ')} y ${n.length - 2} más` : `${n.slice(0, -1).join(', ')} y ${n.at(-1)}`);
const FRASE = {
  frio: (n) => `Protege del frío: ${n}.`, tierra: (n) => `Mira la tierra: ${n}.`, mirada: (n) => `Dinos cómo ves: ${n}.`, cura: (n) => `Tienes algo pendiente con: ${n}.`,
  maceta: (n) => `Mira si pide maceta nueva: ${n}.`, abono: (n) => `Le toca abono: ${n}.`,
};
/** null si hoy no hay nada que hacer: entonces no se avisa. «Dinos dónde vive» no merece un aviso. */
export function textoAviso(tareas) {
  const t = tareas.filter((x, i) => FRASE[x.tipo] && tareas.findIndex((y) => FRASE[y.tipo] && y.planta.id === x.planta.id) === i); if (!t.length) return null; // de cada planta, solo lo más importante
  const n = new Set(t.map((x) => x.planta.id)).size;
  const frases = Object.keys(FRASE).map((tipo) => { const q = sinRepetir(t.filter((x) => x.tipo === tipo).map((x) => x.planta.nombre)); return q.length ? FRASE[tipo](lista(q)) : null; }).filter(Boolean);
  return { titulo: n === 1 ? `${t[0].planta.nombre} te necesita hoy` : `Hoy, ${n} plantas te necesitan`, cuerpo: frases.slice(0, 2).join(' '), n, ir: 'selva' };
}
export const AVISO_PRUEBA = { titulo: 'Así te avisaremos', cuerpo: 'Una vez al día como mucho, y solo si alguna planta te necesita.', n: 0, ir: 'selva' };
