// «Así quedaría»: del diseño elegido a una imagen que respeta la lista.
// 1. planificar: Claude mira todas las fotos y dice dónde va cada recipiente.
// 2. maqueta: se dibujan ahí, con su forma, color y tamaño.
// 3. El generador convierte la maqueta en foto (crearImagen, en imaginar.js).
// 4. comprobar: Claude cuenta lo que ha salido y lo compara con la lista.
import sharp from 'sharp';
import { TAMANOS, elegirMaceta, luces, superficie } from '../../src/lib/diseno.js';
import { esOrientativa } from '../../src/lib/foto-producto.js';
import { coste } from './gasto.js';

const MODELO = process.env.CLAUDE_VISION_MODEL || 'claude-sonnet-5-6';
const DONDE = {
  borde: 'on the floor, against the railing, parapet or fence at the outer edge', casa: 'on the floor, against the house wall, keeping doors clear', laterales: 'on the floor, along the two short side walls',
  esquinas: 'on the floor, in the corners', centro: 'on the floor, in the middle, leaving room to walk',
};
const SUELO = {
  cesped_artificial: 'short, natural-looking green artificial grass, neatly fitted', cesped_natural: 'freshly mown real lawn',
  tarima: 'interlocking acacia wood deck tiles, 30 x 30 cm, warm brown', grava: 'white decorative gravel, contained at the edges',
};
const ASPECTO = { barro: 'plain round terracotta clay pot', ligera: 'simple round lightweight white pot', diseno: 'minimalist round designer pot', metal: 'matte anthracite powder-coated steel planter with clean straight edges' };
const COLOR = { barro: '#C0714A', metal: '#3E4246', BL: '#EFEDE8', NE: '#2B2B2B', GR: '#9A9A98', AN: '#3E4246', TE: '#C0714A', VE: '#7C8B4A', NA: '#C9A97C' };
const FLOR = { lavanda: '#8A6BB5', hortensia: '#C79AD0', heuchera: '#7A2F43', pensamiento: '#6B4FA8', geranio: '#D2453F', rosal_mini: '#D9728C', jazmin_estrella: '#F2F0E4', salvia: '#8FA08A', festuca: '#8FA9A6', limonero: '#E8C93A', fresa: '#D2453F', pimiento_ornamental: '#D9552B' };
const ALTO_PLANTA = { 1: 28, 2: 55, 3: 120 }; // cm, una temporada después de plantar

/** Un recipiente por fila, con nombre propio: 1a, 1b, 2a… Lo mismo que se paga, ni uno más. */
export function inventario(p, { especies, productos }) {
  const conLuz = p.luz && luces(p, productos).length > 0;
  return p.conjuntos.flatMap((c, i) => {
    const m = c.tamano === 'tierra' ? null : elegirMaceta(productos, c.estilo || p.estilo, c.tamano);
    const ancho = m?.largo_cm || m?.diametro_cm || TAMANOS[c.tamano].cm; const cuadrada = !!m?.largo_cm || m?.estilo === 'metal';
    const base = {
      grupo: i + 1, zona: c.zona, tierra: c.tamano === 'tierra', cuadrada, ancho: c.tamano === 'tierra' ? 150 : ancho, fondo: m?.ancho_cm || ancho, alto: c.tamano === 'tierra' ? 6 : m?.alto_cm || Math.round(ancho * 0.9),
      color: m?.tono || COLOR[m?.color] || COLOR[m?.estilo] || '#EFEDE8', foto: esOrientativa(m) ? null : m?.imagen_url || null, sku: m?.sku || null, aspecto: c.tamano === 'tierra' ? 'planting bed directly in the ground, with mulch' : m?.visual || ASPECTO[m?.estilo] || 'plain round pot', luz: conLuz && !!m?.admite_luz,
      plantas: c.plantas.map((x) => { const e = especies.find((y) => y.slug === x.especie); return { slug: x.especie, n: x.unidades, nombre: e ? `${e.botanico}` : x.especie, alto: ALTO_PLANTA[e?.tamano || 1], color: FLOR[x.especie] || '#5C8A4A' }; }),
    };
    return Array.from({ length: c.repeticiones }, (_, k) => ({ ...base, id: `${i + 1}${String.fromCharCode(97 + k)}` }));
  });
}

const medida = (x) => (x.cuadrada ? `${x.ancho} cm long, ${x.fondo} cm deep, ${x.alto} cm high` : `${x.ancho} cm across, ${x.alto} cm high`);
const plantas = (x) => x.plantas.map((y) => `${y.n} ${y.nombre} about ${y.alto} cm tall`).join(' and ');

async function claude(content, schema, max) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, signal: AbortSignal.timeout(60_000),
    body: JSON.stringify({ model: MODELO, max_tokens: max, output_config: { effort: 'low', format: { type: 'json_schema', schema } }, messages: [{ role: 'user', content }] }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Claude ${res.status}: ${data.error?.message}`);
  if (data.stop_reason !== 'end_turn') throw new Error(`Claude: ${data.stop_reason}`);
  return { ...JSON.parse(data.content.filter((b) => b.type === 'text').map((b) => b.text).join('')), coste: coste(MODELO, data.usage) };
}
const objeto = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const lista = (items) => ({ type: 'array', items }); const num = { type: 'integer' }; const txt = { type: 'string' };
const imagen = (data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } });

/** Dónde va cada recipiente en cada foto. Coordenadas de 0 a 1000. */
export async function planificar(inv, r, p, fotos) {
  const texto = `These ${fotos.length} photo(s), numbered from 0, show the same real outdoor space from different spots: ${r.medidas.largo} m along the house by ${r.medidas.fondo} m deep. You are placing the containers of a planting design in it.

Containers (${inv.length} in total, each one exists once):
${inv.map((x) => `- ${x.id}: ${x.aspecto}, ${medida(x)}, planted with ${plantas(x)}. Wanted: ${DONDE[x.zona]}.`).join('\n')}

For each photo, list the containers that would be seen in it and the box of the container alone, without its plants: x1, y1 (top left) and x2, y2 (bottom right), as integers from 0 to 1000 of the photo width and height.
- They stand on the floor, never on a parapet, ledge, table or furniture. y2 is where it touches the floor.
- True scale with perspective: a chair seat is 45 cm high, a table 74 cm, a parapet or railing 90 to 110 cm, a door 205 cm. The far ones look smaller.
- Do not cover furniture, doors or plants that are already there; use the free floor. Boxes do not overlap each other.
- Use the whole length of the space, near, middle and far, instead of piling them up at the far end: when there is free floor close to the camera, put some there, where they are clearly seen. The wanted zones are a guide; move a container to the nearest free spot if its zone is full or out of sight. Decide first where each container stands in the real space, then where each photo sees it. If two photos show the same corner, the same container appears in both; never put one container in two different places. Leave out of a photo what that angle does not show.
- Every container must appear in at least one photo if any photo shows a suitable free spot.
"existentes": plants, pots and furniture already in that photo, in a few words. "es_espacio": false if the photo is not an outdoor space.`;
  const s = objeto({ fotos: lista(objeto({ foto: num, es_espacio: { type: 'boolean' }, existentes: txt, recipientes: lista(objeto({ id: txt, x1: num, y1: num, x2: num, y2: num })) })) });
  const plan = await claude([...fotos.map(imagen), { type: 'text', text: texto }], s, 6000);
  const ids = new Map(inv.map((x) => [x.id, x])); const lim = (n) => Math.min(1000, Math.max(0, n));
  return { coste: plan.coste, fotos: fotos.map((_, i) => {
    const f = plan.fotos.find((x) => x.foto === i); const vistos = new Set();
    return { es_espacio: f?.es_espacio !== false, existentes: f?.existentes || '', recipientes: (f?.recipientes || []).map((c) => ({ ...c, x1: lim(c.x1), y1: lim(c.y1), x2: lim(c.x2), y2: lim(c.y2) }))
      .filter((c) => ids.has(c.id) && c.x2 - c.x1 > 8 && c.y2 - c.y1 > 5 && !vistos.has(c.id) && vistos.add(c.id)) };
  }) };
}

const tono = (hex, f) => `#${[1, 3, 5].map((i) => Math.min(255, Math.max(0, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, '0')).join('')}`;
function dibujo(x, c, W, H) {
  const l = (c.x1 / 1000) * W; const d = (c.x2 / 1000) * W; const t = (c.y1 / 1000) * H; const b = (c.y2 / 1000) * H; const w = d - l; const h = b - t; const cm = h / x.alto;
  const matas = x.plantas.flatMap((y) => Array(y.n).fill(y)); const paso = w / matas.length;
  const verde = matas.map((y, i) => { const cx = l + paso * (i + 0.5); const ph = y.alto * (x.tierra ? (w / x.ancho) : cm); const rx = Math.max(paso * 0.62, ph * 0.3); return `<ellipse cx="${cx}" cy="${t - ph * 0.42}" rx="${rx}" ry="${ph * 0.55}" fill="#5C8A4A"/><ellipse cx="${cx}" cy="${t - ph * 0.68}" rx="${rx * 0.72}" ry="${ph * 0.26}" fill="${y.color}"/>`; }).join('');
  const cuerpo = x.tierra ? `<ellipse cx="${(l + d) / 2}" cy="${(t + b) / 2}" rx="${w / 2}" ry="${h / 2}" fill="#6B4A32"/>`
    : x.cuadrada ? `<rect x="${l}" y="${t}" width="${w}" height="${h}" fill="${x.color}"/><rect x="${l}" y="${t}" width="${w}" height="${Math.max(2, h * 0.07)}" fill="${tono(x.color, 1.25)}"/>`
      : `<path d="M${l} ${t}L${d} ${t}L${d - w * 0.12} ${b}Q${(l + d) / 2} ${b + h * 0.08} ${l + w * 0.12} ${b}Z" fill="${x.color}"/><ellipse cx="${(l + d) / 2}" cy="${t}" rx="${w / 2}" ry="${Math.max(2, h * 0.08)}" fill="${tono(x.color, 0.8)}"/>`;
  return `${verde}${cuerpo}${x.luz ? `<rect x="${l}" y="${b - Math.max(3, h * 0.05)}" width="${w}" height="${Math.max(3, h * 0.05)}" fill="#FFE2A0"/>` : ''}`;
}

/** La foto con los recipientes ya dibujados en su sitio, de lejos a cerca. */
export async function maqueta(foto, inv, colocados) {
  const base = sharp(Buffer.from(foto, 'base64')).rotate(); const { data, info } = await base.jpeg({ quality: 92 }).toBuffer({ resolveWithObject: true });
  const W = info.width; const H = info.height;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${[...colocados].sort((a, b) => a.y2 - b.y2).map((c) => dibujo(inv.find((x) => x.id === c.id), c, W, H)).join('')}</svg>`;
  return (await sharp(data).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 90 }).toBuffer()).toString('base64');
}

/** Lo que se le pide al generador sobre la maqueta. Va en inglés porque así sigue mejor las medidas. */
export function pedido(p, r, inv, colocados, existentes, noche, correccion, muestras = []) {
  const aqui = [...colocados].sort((a, b) => a.x1 - b.x1).map((c) => ({ c, x: inv.find((y) => y.id === c.id) })); const conLuz = aqui.some(({ x }) => x.luz);
  const muestra = (x) => { const n = muestras.indexOf(x.sku); return n < 0 ? '' : ` (the pot of sample ${n + 1})`; };
  return `${muestras.length ? 'The first image' : 'This'} is a real photo of an outdoor space on which ${aqui.length} flat, cartoon-like mock-up${aqui.length === 1 ? ' of a planted container has' : 's of planted containers have'} been drawn. Turn the result into one photorealistic photo.

Replace each mock-up with the real thing, in exactly the same place and at the same size, standing on the floor. From left to right:
${aqui.map(({ c, x }, i) => `${i + 1}. At ${Math.round((c.x1 + c.x2) / 20)}% from the left and ${Math.round(c.y2 / 10)}% from the top: ${x.aspecto}${muestra(x)}, ${medida(x)}, planted with ${plantas(x)}${x.luz ? ', with a slim warm white LED strip along its lower edge' : ''}.`).join('\n')}

${muestras.length ? `The second image is only a sample sheet with the real pots on sale, in a row: sample 1 is the leftmost. Copy the shape, colour and texture of each pot from it, but nothing else: not its background or its plants.\n\n` : ''}There must be exactly ${aqui.length} new container${aqui.length === 1 ? '' : 's'}. Do not add any other pot, plant or object anywhere, and nothing new on parapets, ledges, tables or walls.${p.suelo ? `\nAlso cover ${p.suelo.m2 >= superficie(r) * 0.85 ? 'the whole floor' : `part of the floor (about ${p.suelo.m2} of ${superficie(r)} square metres)`} with ${SUELO[p.suelo.tipo]}.` : '\nKeep the floor exactly as it is.'}
Everything else stays exactly as in the photo: camera, framing, walls, ceiling, awning, railing, furniture, doors, views and what was already there${existentes ? ` (${existentes.slice(0, 200)})` : ''}. If there are people or pets, leave them as they are, and do not add any. No text or logos.
${noche ? `Change the light to dusk, just after sunset.${conLuz ? ' The LED strips are on, with a gentle warm glow.' : ''}` : 'Keep the same light and weather.'} No trace of the flat mock-ups may remain: real materials, real leaves, correct shadows and contact with the floor.${correccion ? `\n\nImportant, a previous attempt got this wrong: ${correccion.slice(0, 400)}` : ''}`;
}

/** Cuenta lo que ha salido y lo compara con lo que tenía que salir. */
export async function comprobar(antes, despues, inv, colocados, suelo, noche) {
  const s = objeto({ nuevos: num, sobran: num, faltan: num, maceta_distinta: num, encima_de_algo: num, quitado: { type: 'boolean' }, correccion: txt });
  const x = await claude([imagen(antes), imagen(despues), { type: 'text', text: `The first image is a photo of an outdoor space. The second should be the same photo with exactly ${colocados.length} new planted containers standing on the floor:
${colocados.map((c) => { const y = inv.find((z) => z.id === c.id); return `- near x ${Math.round((c.x1 + c.x2) / 20)}%, y ${Math.round(c.y2 / 10)}%: ${y.aspecto}, planted with ${plantas(y)}`; }).join('\n')}
${suelo ? `The floor is also meant to change to ${SUELO[suelo.tipo]}: that is correct, ignore it.` : 'The floor should not change.'}${noche ? ' The light is meant to change to dusk, with lamps and LED strips on: that is correct, ignore it.' : ''}
Compare them carefully. "nuevos": how many containers are in the second and not in the first. "sobran": new containers that are not on the list. "faltan": containers on the list that are missing. "maceta_distinta": containers with a clearly different shape or colour from the list. "encima_de_algo": new containers standing on a parapet, table or furniture. "quitado": true if furniture, plants or parts of the building have disappeared. "correccion": one or two sentences in English telling an image editor what to fix, or empty if it is right.` }], s, 2000);
  return { ...x, fallos: x.sobran + x.faltan + x.encima_de_algo + x.maceta_distinta * 0.5 + (x.quitado ? 1 : 0) };
}

/** Hoja con las fotos de las macetas elegidas, en fila, para que el generador copie las de verdad. */
export async function muestrario(inv) {
  const vistas = [...new Map(inv.filter((x) => x.foto && x.sku).map((x) => [x.sku, x.foto]))].slice(0, 6); const L = 360;
  const fotos = (await Promise.all(vistas.map(async ([sku, url]) => {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(6000) }); if (!res.ok) return null;
      return { sku, img: await sharp(Buffer.from(await res.arrayBuffer())).resize(L, L, { fit: 'contain', background: '#fff' }).flatten({ background: '#fff' }).toBuffer() };
    } catch { return null; }
  }))).filter(Boolean);
  if (!fotos.length) return null;
  const hoja = await sharp({ create: { width: (L + 20) * fotos.length, height: L, channels: 3, background: '#fff' } }).composite(fotos.map((f, i) => ({ input: f.img, left: i * (L + 20), top: 0 }))).jpeg({ quality: 88 }).toBuffer();
  return { skus: fotos.map((f) => f.sku), hoja: hoja.toString('base64') };
}

/** Qué grupos del plano se ven en una foto y cuántos de cada uno. */
export const seVen = (inv, colocados) => colocados.reduce((n, c) => { const g = inv.find((x) => x.id === c.id).grupo; return { ...n, [g]: (n[g] || 0) + 1 }; }, {});
