// Describe el diseño para el generador de imágenes: solo lo que se ha elegido, con sus medidas reales.
import { TAMANOS, elegirMaceta, luces, superficie } from '../../src/lib/diseno.js';

const DONDE = {
  borde: 'against the railing or fence at the outer edge, on the inside',
  casa: 'against the house wall, keeping the doorway clear',
  laterales: 'along the side walls',
  esquinas: 'in the corners',
  centro: 'in the middle, leaving room to walk',
};
const SUELO = {
  cesped_artificial: 'short, natural-looking green artificial grass, neatly fitted', cesped_natural: 'freshly mown real lawn',
  tarima: 'interlocking acacia wood deck tiles, 30 x 30 cm, warm brown', grava: 'white decorative gravel, contained at the edges',
};
const POR_DEFECTO = { barro: 'plain terracotta clay pot', ligera: 'simple white lightweight pot', diseno: 'minimalist matte grey designer pot', metal: 'matte anthracite powder-coated steel planter with clean straight edges' };

function recipiente(c, estilo, productos) {
  if (c.tamano === 'tierra') return 'a group planted directly in the ground, in a mulched bed about 1.5 m wide';
  const m = elegirMaceta(productos, estilo, c.tamano);
  const medida = m?.largo_cm ? `${m.largo_cm} cm long, ${m.ancho_cm} cm deep and ${m.alto_cm} cm high` : `${m?.diametro_cm || TAMANOS[c.tamano].cm} cm across`;
  return `${m?.visual || POR_DEFECTO[m?.estilo] || 'plain pot'}, ${medida}`;
}

/** Texto para el generador. Va en inglés porque así sigue mejor las medidas y los materiales. */
export function describirEscena(p, r, { especies, productos }, noche) {
  const nombre = (s) => { const e = especies.find((x) => x.slug === s); return e ? `${e.nombre} (${e.botanico})` : s; };
  const alto = (s) => ({ 1: '20-30 cm tall', 2: '50-70 cm tall', 3: '110-140 cm tall' }[especies.find((x) => x.slug === s)?.tamano] || '');
  const conLuz = p.luz && luces(p, productos).length > 0;
  const cuantas = p.conjuntos.filter((c) => c.tamano !== 'tierra').reduce((n, c) => n + c.repeticiones, 0);
  const lineas = p.conjuntos.map((c) => `- ${c.repeticiones} x ${recipiente(c, c.estilo || p.estilo, productos)}; ${c.zona === 'esquinas' && c.repeticiones === 1 ? 'in one corner only' : DONDE[c.zona]}. In each one: ${c.plantas.map((x) => `${x.unidades} ${nombre(x.especie)}, ${alto(x.especie)}`).join('; ')}.`);
  if (p.suelo) lineas.push(`- Floor: about ${p.suelo.m2} of the ${superficie(r)} square metres covered with ${SUELO[p.suelo.tipo]}.`);
  if (conLuz) lineas.push('- A slim warm white LED strip (3000 K) along the lower edge of every steel planter.');
  return `Edit this photo of a real outdoor space so its owner can see a planting design already in place.

Keep the photo recognisable: same camera position, framing, lens, walls, floor, railing, views and any furniture. Do not move, replace or remove anything that is already there. If there are people or pets, leave them exactly as they are, and do not add any. No text, logos or watermarks.

Add only what is on this list, at true scale. The space is ${r.medidas.largo} m wide along the house and ${r.medidas.fondo} m deep. If part of it falls outside this photo, show only what this angle would show; never squeeze everything in.
${lineas.join('\n')}
${cuantas ? `In total there are exactly ${cuantas} new container${cuantas === 1 ? '' : 's'}: count them, and do not add extra ones. Use chair seats (about 45 cm high) and floor tiles as the scale reference, so a 25 cm high planter is clearly lower than a chair seat.
` : ''}
${noche ? `Change the light to dusk, just after sunset, with a soft blue sky.${conLuz ? ' The LED strips are on and give a gentle warm glow on the floor and the leaves.' : ' Only the light already present in the photo.'}` : 'Keep the same daylight, weather and shadows direction as the photo.'}
Plants look healthy and real, as they would one season after planting: not overgrown, no plants that are not on the list. Photorealistic, with matching perspective, shadows and contact with the floor.`;
}
