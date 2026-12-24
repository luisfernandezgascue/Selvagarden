// «Diseña tu espacio»: preguntas, filtros y cálculo. Sin pantalla ni red: lo usan la app, el servidor y las pruebas.
// La IA solo propone qué planta va en cada sitio. Qué plantas puede usar, cuántas caben,
// la tierra, el peso y el precio salen siempre de aquí y del catálogo.

export const PREGUNTAS = [
  { id: 'espacio', corto: 'Espacio', titulo: '¿Qué espacio quieres transformar?', opciones: [
    { v: 'terraza', t: 'Terraza', e: '🌤️' }, { v: 'balcon', t: 'Balcón', e: '🪟' }, { v: 'atico', t: 'Ático o azotea', e: '🏙️' },
    { v: 'patio', t: 'Patio', e: '🧱' }, { v: 'jardin', t: 'Jardín', e: '🌳' }] },
  { id: 'lugar', corto: 'Dónde', titulo: '¿Dónde está?', ayuda: 'El frío y el viento de la zona deciden qué plantas aguantan.', opciones: [
    { v: 'hiela', t: 'Hiela a menudo', e: '❄️' }, { v: 'alguna', t: 'Alguna helada', e: '🌬️' }, { v: 'nunca', t: 'Casi nunca hiela', e: '☀️' }] },
  { id: 'medidas', corto: 'Medidas', titulo: '¿Cuánto mide, más o menos?', ayuda: 'Un paso largo es cerca de un metro.' },
  { id: 'base', corto: 'Estilo', titulo: '¿Qué te imaginas?', ayuda: 'Marca todo lo que te guste.', varias: true, opciones: [
    { v: 'macetas', t: 'Jardineras y macetas', e: '🪴' }, { v: 'cesped_artificial', t: 'Césped artificial', e: '🟩' },
    { v: 'cesped_natural', t: 'Césped natural', e: '🌱' }, { v: 'tarima', t: 'Tarima', e: '🪵' }, { v: 'grava', t: 'Grava o piedra', e: '🪨' },
    { v: 'vertical', t: 'Pared verde o trepadoras', e: '🌿' }] },
  { id: 'uso', corto: 'Para qué', titulo: '¿Para qué lo quieres?', ayuda: 'Puedes marcar varias.', varias: true, opciones: [
    { v: 'comer', t: 'Comer y sentarse fuera', e: '🍽️' }, { v: 'huerto', t: 'Huerto y aromáticas', e: '🍅' }, { v: 'intimidad', t: 'Sombra e intimidad', e: '⛱️' },
    { v: 'mirar', t: 'Verlo bonito desde dentro', e: '🖼️' }, { v: 'jugar', t: 'Que jueguen los niños', e: '🪁' }] },
  { id: 'sol', corto: 'Sol', titulo: '¿Hacia dónde mira?', ayuda: 'Por el este sale el sol; por el oeste se pone.', opciones: [
    { v: 'este', t: 'Este: sol de mañana', e: '🌅' }, { v: 'sur', t: 'Sur: sol casi todo el día', e: '☀️' }, { v: 'oeste', t: 'Oeste: sol de tarde', e: '🌇' },
    { v: 'norte', t: 'Norte: poco sol', e: '🌥️' }, { v: 'no_se', t: 'No lo sé', e: '🧭' }],
    sombras: [{ v: 'nada', t: 'Nada le hace sombra' }, { v: 'algo', t: 'Algo de sombra' }, { v: 'mucha', t: 'Casi todo en sombra' }] },
  { id: 'convive', corto: 'Con quién', titulo: '¿Quién va a andar por ahí?', ayuda: 'Si hay niños o mascotas, dejo fuera las plantas tóxicas o con pinchos.', varias: true, opciones: [
    { v: 'ninos', t: 'Niños pequeños', e: '🧒' }, { v: 'perro', t: 'Perro', e: '🐕' }, { v: 'gato', t: 'Gato', e: '🐈' }, { v: 'nadie', t: 'Ninguno', e: '🙂', sola: true }] },
  { id: 'tiempo', corto: 'Cuidados', titulo: '¿Cuánto tiempo quieres dedicarle?', opciones: [
    { v: 'poco', t: 'El mínimo', e: '😌' }, { v: 'normal', t: 'Un rato a la semana', e: '🙂' }, { v: 'mucho', t: 'Me encanta, lo que haga falta', e: '🤩' }] },
  { id: 'agua', corto: 'Agua', titulo: '¿Hay un grifo fuera?', ayuda: 'Con grifo se puede poner riego automático.', opciones: [
    { v: 'si', t: 'Sí', e: '🚰' }, { v: 'no', t: 'No, regaré a mano', e: '🪣' }] },
  { id: 'presupuesto', corto: 'Presupuesto', titulo: '¿Con qué presupuesto te sentirías cómodo?', ayuda: 'Solo plantas y materiales.', opciones: [
    { v: '150', t: 'Hasta 150 €', e: '🌱' }, { v: '400', t: 'Hasta 400 €', e: '🌿' }, { v: '1000', t: 'Hasta 1.000 €', e: '🌳' }, { v: 'libre', t: 'Prefiero ver opciones', e: '✨' }] },
  { id: 'fotos', corto: 'Fotos', titulo: 'Enséñame cómo está ahora', ayuda: 'Hasta 4 fotos. Son la base del diseño, y luego podrás verlo puesto en ellas. Las analiza una inteligencia artificial y no guardamos las originales.' },
];
const P = Object.fromEntries(PREGUNTAS.map((p) => [p.id, p]));
export const MAX_FOTOS = 4;
export const IMAGENES_POR_DISENO = 8; // dos vueltas a sus cuatro fotos
export const PROPUESTAS = { facil: 'Fácil', vivir: 'Para vivirlo', todo_el_ano: 'Todo el año' };
export const ZONAS = { borde: 'Junto a la barandilla o valla', casa: 'Junto a la pared de la casa', laterales: 'En los laterales', esquinas: 'En las esquinas', centro: 'En el centro' };
export const ESTILOS = { barro: 'Barro', ligera: 'Ligera', diseno: 'De diseño', metal: 'Metal con luz' };
export const SUELOS = { cesped_artificial: 'Césped artificial', cesped_natural: 'Césped natural', tarima: 'Tarima', grava: 'Grava o piedra' };
// huecos: cuánta planta cabe. Una pequeña ocupa 1, una mediana 3 y una grande 5.
export const TAMANOS = {
  pequena: { t: 'Pequeña', cm: 17, min: 15, max: 21, litros: 3, huecos: 1 },
  mediana: { t: 'Mediana', cm: 27, min: 22, max: 34, litros: 10, huecos: 3 },
  grande: { t: 'Grande', cm: 40, min: 35, max: 200, litros: 34, huecos: 7 },
  jardinera: { t: 'Jardinera', cm: 80, largo: [55, 125], alto: [12, 29], litros: 40, huecos: 5 },
  jardinera_grande: { t: 'Jardinera grande', cm: 100, largo: [75, 160], alto: [30, 70], litros: 120, huecos: 9 },
  tierra: { t: 'En tierra', cm: 90, litros: 10, huecos: 12 }, // grupo plantado en el suelo, sin maceta: solo en jardín
};
const OCUPA = { 1: 1, 2: 3, 3: 5 };
const ALTURA = new Set(['terraza', 'balcon', 'atico']); // espacios sobre una estructura

const valores = (id) => P[id].opciones.map((o) => o.v);
const una = (id, v) => { if (!valores(id).includes(v)) throw new Error(`Falta responder: ${P[id].titulo}`); return v; };
const varias = (id, v) => {
  const ok = [...new Set(Array.isArray(v) ? v : [])].filter((x) => valores(id).includes(x));
  if (!ok.length) throw new Error(`Falta responder: ${P[id].titulo}`);
  return ok;
};
const texto = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const metros = (n) => { const x = Math.round(Number(String(n).replace(',', '.')) * 10) / 10; if (!(x >= 0.5 && x <= 60)) throw new Error('Revisa las medidas: entre 0,5 y 60 metros'); return x; };

/** Deja solo respuestas válidas. Lanza un error en español si falta algo. */
export function validarRespuestas(r = {}) {
  const convive = varias('convive', r.convive);
  return {
    espacio: una('espacio', r.espacio),
    lugar: { municipio: texto(r.lugar?.municipio, 60), invierno: una('lugar', r.lugar?.invierno) },
    medidas: { largo: metros(r.medidas?.largo), fondo: metros(r.medidas?.fondo) },
    base: varias('base', r.base),
    uso: varias('uso', r.uso),
    sol: { mira: una('sol', r.sol?.mira), sombra: P.sol.sombras.some((s) => s.v === r.sol?.sombra) ? r.sol.sombra : 'nada' },
    convive: convive.length > 1 ? convive.filter((c) => c !== 'nadie') : convive,
    tiempo: una('tiempo', r.tiempo),
    agua: una('agua', r.agua),
    presupuesto: una('presupuesto', r.presupuesto),
    notas: texto(r.notas, 300),
  };
}

/** Las respuestas en frases cortas, para que el cliente las repase y para la IA. */
export function resumirRespuestas(r) {
  const t = (id, v) => P[id].opciones.find((o) => o.v === v)?.t || '';
  const lista = (id, v) => (v || []).map((x) => t(id, x)).join(', ');
  return {
    espacio: t('espacio', r.espacio),
    lugar: [r.lugar?.municipio, t('lugar', r.lugar?.invierno)].filter(Boolean).join(' · '),
    medidas: r.medidas?.largo && r.medidas?.fondo ? `${String(r.medidas.largo).replace('.', ',')} × ${String(r.medidas.fondo).replace('.', ',')} m` : '',
    base: lista('base', r.base),
    uso: lista('uso', r.uso),
    sol: [t('sol', r.sol?.mira), r.sol?.sombra && r.sol.sombra !== 'nada' ? P.sol.sombras.find((s) => s.v === r.sol.sombra)?.t : ''].filter(Boolean).join(' · '),
    convive: lista('convive', r.convive),
    tiempo: t('tiempo', r.tiempo),
    agua: t('agua', r.agua),
    presupuesto: t('presupuesto', r.presupuesto),
  };
}

export const superficie = (r) => Math.round(r.medidas.largo * r.medidas.fondo * 10) / 10;
export const topePresupuesto = (r) => (r.presupuesto === 'libre' ? null : Number(r.presupuesto));
export const sobreEstructura = (r) => ALTURA.has(r.espacio);

function luzDelSitio({ mira, sombra }) {
  const nivel = { sur: 2, oeste: 2, este: 1, norte: 0 }[mira];
  if (sombra === 'mucha') return ['sombra'];
  if (nivel === undefined) return ['sol', 'media', 'sombra'];
  return [['sombra', 'media', 'sol'][Math.max(0, nivel - (sombra === 'algo' ? 1 : 0))]];
}

/** Plantas que de verdad pueden vivir ahí. «productos»: el catálogo ya etiquetado. */
export function especiesPosibles(r, especies, productos) {
  const luz = luzDelSitio(r.sol);
  const frio = { hiela: ['resiste', 'temporada'], alguna: ['resiste', 'temporada', 'protege'], nunca: ['resiste', 'temporada', 'protege', 'no_hiela'] }[r.lugar.invierno];
  const cuidado = r.convive.some((c) => c !== 'nadie');
  return especies
    .filter((e) => frio.includes(e.frio) && e.luz.some((l) => luz.includes(l)) && (!cuidado || e.seguridad === 'segura'))
    .map((e) => {
      const opciones = productos.filter((p) => p.tipo === 'planta' && p.especie === e.slug);
      return { ...e, disponible: opciones.length > 0, desde: opciones.length ? Math.min(...opciones.map((p) => p.precio_venta)) : null };
    })
    .sort((a, b) => b.disponible - a.disponible || a.nombre.localeCompare(b.nombre, 'es'));
}

export const esJardinera = (tamano) => !!TAMANOS[tamano]?.largo;
export const nombreConjunto = (tamano) => (tamano === 'tierra' ? 'Grupo plantado en tierra' : esJardinera(tamano) ? TAMANOS[tamano].t : `Maceta ${TAMANOS[tamano].t.toLowerCase()}`);
const deExterior = (p) => p.lugares?.some((l) => l !== 'interior');
const recipientes = (productos) => productos.filter((p) => ((p.tipo === 'maceta' && p.diametro_cm >= TAMANOS.pequena.min) || (p.tipo === 'jardinera' && p.largo_cm)) && deExterior(p));

export function estilosDisponibles(productos) {
  const hay = new Set(recipientes(productos).map((p) => p.estilo));
  return Object.keys(ESTILOS).filter((e) => hay.has(e));
}

/** Maceta o jardinera del estilo pedido y, si no la hay en esa medida, la más barata que sirva. */
export function elegirMaceta(productos, estilo, tamano) {
  if (tamano === 'tierra') return null;
  const { min, max, largo, alto } = TAMANOS[tamano]; const entre = (n, [a, b]) => n >= a && n <= b;
  const sirven = recipientes(productos).filter((p) => (largo ? p.tipo === 'jardinera' && entre(p.largo_cm, largo) && entre(p.alto_cm, alto) : p.tipo === 'maceta' && entre(p.diametro_cm, [min, max])));
  const orden = (p) => (p.estilo === estilo ? 0 : 1);
  return sirven.sort((a, b) => orden(a) - orden(b) || a.precio_venta - b.precio_venta || a.sku.localeCompare(b.sku))[0] || null;
}

/** Planta de esa especie que cabe en la maceta: la más barata cuyo cepellón entra. */
function elegirPlanta(productos, especie, tamano) {
  const opciones = productos.filter((p) => p.tipo === 'planta' && p.especie === especie).sort((a, b) => a.precio_venta - b.precio_venta);
  return opciones.find((p) => !p.diametro_cm || p.diametro_cm < TAMANOS[tamano].cm) || null;
}

/** La combinación de sacos más barata que cubre los litros que hacen falta. */
export function elegirTierra(productos, litros) {
  const sacos = productos.filter((p) => p.tipo === 'sustrato' && p.estilo === 'universal' && p.litros > 0 && p.precio_venta > 0);
  if (!sacos.length || litros <= 0) return [];
  const tope = Math.ceil(litros);
  const mejor = Array(tope + 1).fill(null); mejor[0] = { precio: 0, usa: [] };
  for (let l = 1; l <= tope; l++) {
    for (const s of sacos) {
      const previo = mejor[Math.max(0, l - Number(s.litros))];
      const precio = previo.precio + s.precio_venta;
      if (!mejor[l] || precio < mejor[l].precio) mejor[l] = { precio, usa: [...previo.usa, s] };
    }
  }
  const n = new Map(); for (const s of mejor[tope].usa) n.set(s, (n.get(s) || 0) + 1);
  return [...n].map(([producto, unidades]) => ({ producto, unidades }));
}

const entero = (n, min, max) => Math.min(max, Math.max(min, Math.round(Number(n)) || min));
export const cuantasMacetas = (p) => p.conjuntos.reduce((s, c) => s + c.repeticiones, 0);
/** Más macetas que esto agobian el espacio. */
export const maxMacetas = (r) => Math.max(3, Math.min(24, Math.floor(Math.min(superficie(r) * 1.3, (r.medidas.largo + r.medidas.fondo) * 1.6))));

/** Convierte lo que propone la IA en algo que cabe y existe: descarta plantas no permitidas y lo que no entra. */
export function sanearPropuesta(ia, r, posibles, productos) {
  const permitidas = new Map(posibles.map((e) => [e.slug, e]));
  const estilos = estilosDisponibles(productos);
  let quedan = maxMacetas(r);
  const conjuntos = [];
  for (const c of (ia.conjuntos || []).slice(0, 7)) {
    if (quedan <= 0) break;
    let tamano = TAMANOS[c.tamano] ? c.tamano : 'mediana';
    if (tamano === 'tierra' && r.espacio !== 'jardin') tamano = 'grande';
    if (tamano === 'jardinera_grande' && r.espacio === 'balcon') tamano = 'jardinera'; // llena pesa demasiado para un balcón
    const mayor = Math.max(0, ...(c.plantas || []).map((p) => permitidas.get(p.especie)?.tamano || 0));
    if (!mayor) continue;
    if (mayor === 3 && tamano !== 'tierra' && tamano !== 'jardinera_grande') tamano = 'grande'; else if (mayor === 2 && tamano === 'pequena') tamano = 'mediana';
    let libres = TAMANOS[tamano].huecos;
    const plantas = [];
    for (const { especie, unidades } of c.plantas) {
      const e = permitidas.get(especie);
      if (!e || plantas.some((x) => x.especie === especie)) continue;
      const n = Math.min(entero(unidades, 1, 12), Math.floor(libres / OCUPA[e.tamano]));
      if (n > 0) { plantas.push({ especie, unidades: n }); libres -= n * OCUPA[e.tamano]; }
    }
    if (!plantas.length) continue;
    const caben = esJardinera(tamano) ? Math.max(1, Math.floor((r.medidas.largo + 2 * r.medidas.fondo) / 1.2)) : 10; // puestas en fila contra los bordes
    const repeticiones = Math.min(entero(c.repeticiones, 1, 10), quedan, caben);
    quedan -= repeticiones;
    conjuntos.push({ zona: ZONAS[c.zona] ? c.zona : 'laterales', tamano, repeticiones, plantas, motivo: texto(c.motivo, 200), ...(ESTILOS[c.estilo] && tamano !== 'tierra' ? { estilo: c.estilo } : {}) });
  }
  const suelo = r.base.includes(ia.suelo?.tipo) && SUELOS[ia.suelo.tipo]
    ? { tipo: ia.suelo.tipo, m2: Math.max(1, Math.min(Math.round(superficie(r)), Math.round(Number(ia.suelo.m2)) || 1)) } : null;
  return {
    tipo: PROPUESTAS[ia.tipo] ? ia.tipo : 'facil', titulo: texto(ia.titulo, 60), idea: texto(ia.idea, 320),
    estilo: estilos.includes(ia.estilo) ? ia.estilo : estilos[0] || null,
    suelo, conjuntos, riego: r.agua === 'si' && r.tiempo === 'poco',
    cuidados: (ia.cuidados || []).slice(0, 4).map((c) => texto(c, 160)).filter(Boolean), minutos: entero(ia.minutos_semana, 5, 600),
  };
}

/** Todo lo que se puede poner en lugar de una maceta: una opción por medida y estilo. */
export function recipientesPosibles(r, productos) {
  const sale = [];
  for (const tamano of Object.keys(TAMANOS)) {
    if (tamano === 'tierra' || (tamano === 'jardinera_grande' && r.espacio === 'balcon')) continue;
    for (const estilo of Object.keys(ESTILOS)) { const m = elegirMaceta(productos, estilo, tamano); if (m?.estilo === estilo) sale.push({ tamano, estilo, producto: m }); }
  }
  return sale;
}

/** Cambia el recipiente de un grupo. Si crece, repite sus plantas pequeñas para llenarlo; si mengua, se quedan las que caben. */
export function cambiarRecipiente(c, { tamano, estilo }, especies) {
  const ocupa = (s) => OCUPA[especies.find((e) => e.slug === s)?.tamano || 1];
  let libres = TAMANOS[tamano].huecos; const plantas = [];
  for (const x of c.plantas) { const n = Math.min(x.unidades, Math.floor(libres / ocupa(x.especie))); if (n > 0) { plantas.push({ ...x, unidades: n }); libres -= n * ocupa(x.especie); } }
  if (!plantas.length) return null; // no cabe ninguna
  const chicas = plantas.filter((x) => ocupa(x.especie) === 1);
  if (TAMANOS[tamano].huecos > TAMANOS[c.tamano].huecos) for (let i = 0; chicas.length && libres > 0; i++, libres--) chicas[i % chicas.length].unidades += 1;
  return { ...c, tamano, estilo, plantas, motivo: '' };
}

/** Medidas en las que no hay maceta del estilo elegido, y con qué se sustituye. */
export function macetasSustituidas(p, productos) {
  const cambios = new Map();
  for (const c of p.conjuntos) {
    const m = elegirMaceta(productos, c.estilo || p.estilo, c.tamano);
    if (m && !c.estilo && m.estilo !== p.estilo) cambios.set(c.tamano, ESTILOS[m.estilo] || m.estilo);
  }
  return [...cambios].map(([t, estilo]) => `${TAMANOS[t].t.toLowerCase()} (${String(estilo).toLowerCase()})`);
}

/** Luz y transformador para las jardineras y macetas que la admiten. Vacío si no hay ninguna o no la vendemos. */
export function luces(p, productos) {
  const tiras = productos.filter((x) => x.tipo === 'iluminacion' && x.estilo === 'tira' && x.largo_cm).sort((a, b) => b.largo_cm - a.largo_cm);
  const trafo = productos.find((x) => x.tipo === 'iluminacion' && x.estilo === 'transformador');
  if (!tiras.length || !trafo) return [];
  const usa = new Map(); let n = 0;
  for (const c of p.conjuntos) {
    const m = elegirMaceta(productos, c.estilo || p.estilo, c.tamano);
    const tira = m?.admite_luz && tiras.find((t) => t.largo_cm <= (m.largo_cm || m.diametro_cm));
    if (tira) { usa.set(tira, (usa.get(tira) || 0) + c.repeticiones); n += c.repeticiones; }
  }
  return n ? [...[...usa].map(([producto, unidades]) => ({ producto, unidades })), { producto: trafo, unidades: Math.ceil(n / (trafo.cubre || 6)) }] : [];
}

/** El equipo de goteo más barato que llega a todas las macetas; en una jardinera hacen falta varios goteros. */
export function elegirRiego(p, productos) {
  const kits = productos.filter((x) => x.tipo === 'riego').sort((a, b) => a.precio_venta - b.precio_venta);
  const puntos = p.conjuntos.reduce((s, c) => s + c.repeticiones * (c.tamano === 'tierra' ? 6 : esJardinera(c.tamano) ? 4 : 1), 0);
  const kit = kits.find((x) => (x.cubre || Infinity) >= puntos) || kits[kits.length - 1];
  return kit ? { producto: kit, unidades: Math.ceil(puntos / (kit.cubre || puntos || 1)) || 1 } : null;
}

/** Lista de la compra, precio, tierra y peso de una propuesta. Es la única fuente del precio. */
export function calcular(p, productos, especies) {
  const lineas = new Map(); const faltan = new Map();
  const sumar = (producto, unidades, grupo) => {
    const ya = lineas.get(producto.id);
    lineas.set(producto.id, { producto, grupo, unidades: (ya?.unidades || 0) + unidades });
  };
  const nombre = (slug) => especies.find((e) => e.slug === slug)?.nombre || slug;
  let litros = 0; let peso = 0; let pesoMayor = 0;
  for (const c of p.conjuntos) {
    const maceta = elegirMaceta(productos, c.estilo || p.estilo, c.tamano);
    if (maceta) sumar(maceta, c.repeticiones, 'Macetas'); else if (c.tamano !== 'tierra') faltan.set(`m-${c.tamano}`, { nombre: nombreConjunto(c.tamano), unidades: (faltan.get(`m-${c.tamano}`)?.unidades || 0) + c.repeticiones });
    const lleva = Number(maceta?.litros) || TAMANOS[c.tamano].litros;
    litros += lleva * c.repeticiones;
    if (c.tamano !== 'tierra') { peso += lleva * 1.4 * c.repeticiones; pesoMayor = Math.max(pesoMayor, lleva * 1.4); } // tierra empapada, planta y maceta: por lo alto
    for (const x of c.plantas) {
      const planta = elegirPlanta(productos, x.especie, c.tamano);
      const n = x.unidades * c.repeticiones;
      if (planta) sumar(planta, n, 'Plantas'); else faltan.set(x.especie, { nombre: nombre(x.especie), unidades: (faltan.get(x.especie)?.unidades || 0) + n });
    }
  }
  const tierra = Math.ceil(litros * 1.1); // un 10% más: se asienta y siempre se pierde algo
  for (const s of elegirTierra(productos, tierra)) sumar(s.producto, s.unidades, 'Tierra y riego');
  const riego = p.riego && elegirRiego(p, productos);
  if (riego) sumar(riego.producto, riego.unidades, 'Tierra y riego');
  if (p.luz) for (const l of luces(p, productos)) sumar(l.producto, l.unidades, 'Luz');

  const aparte = [];
  if (p.suelo) {
    const s = productos.filter((x) => x.tipo === p.suelo.tipo && x.m2 > 0).sort((a, b) => a.precio_venta / a.m2 - b.precio_venta / b.m2)[0];
    if (s) sumar(s, Math.ceil((p.suelo.m2 * 1.1) / s.m2), 'Suelo'); else aparte.push({ nombre: SUELOS[p.suelo.tipo], m2: p.suelo.m2 });
  }
  const orden = ['Plantas', 'Macetas', 'Luz', 'Suelo', 'Tierra y riego'];
  const lista = [...lineas.values()].sort((a, b) => orden.indexOf(a.grupo) - orden.indexOf(b.grupo) || a.producto.nombre.localeCompare(b.producto.nombre, 'es'));
  return {
    lineas: lista, faltan: [...faltan.values()], aparte, litros: tierra,
    total: Math.round(lista.reduce((s, l) => s + l.producto.precio_venta * l.unidades, 0) * 100) / 100,
    peso: Math.round(peso), pesoMayor: Math.round(pesoMayor),
    macetas: cuantasMacetas(p),
  };
}

/** Si se pasa del presupuesto, primero macetas más baratas y después menos cantidad. */
export function ajustarPresupuesto(p, tope, productos, especies) {
  if (!tope) return p;
  const precio = (x) => calcular(x, productos, especies).total;
  let mejor = p;
  if (precio(mejor) > tope) {
    for (const estilo of estilosDisponibles(productos)) { const x = { ...p, estilo }; if (precio(x) < precio(mejor)) mejor = x; }
  }
  for (let i = 0; i < 60 && precio(mejor) > tope; i++) {
    const opciones = mejor.conjuntos.flatMap((c, k) => {
      const menos = c.repeticiones > 1 ? mejor.conjuntos.map((d, j) => (j === k ? { ...d, repeticiones: d.repeticiones - 1 } : d))
        : mejor.conjuntos.length > 2 ? mejor.conjuntos.filter((_, j) => j !== k) : null;
      return menos ? [{ ...mejor, conjuntos: menos }] : [];
    });
    if (!opciones.length) break;
    // De las que ya entran, la que menos recorta; si ninguna entra, la que más baja.
    const con = opciones.map((x) => [x, precio(x)]);
    const entran = con.filter(([, n]) => n <= tope).sort((a, b) => b[1] - a[1]);
    mejor = (entran[0] || con.sort((a, b) => a[1] - b[1])[0])[0];
  }
  // El texto de la IA puede seguir hablando de lo que se ha quitado: se anota y se retiran esos consejos.
  const queda = new Set(mejor.conjuntos.flatMap((c) => c.plantas.map((x) => x.especie)));
  const quitadas = [...new Set(p.conjuntos.flatMap((c) => c.plantas.map((x) => x.especie)))].filter((s) => !queda.has(s))
    .map((s) => especies.find((e) => e.slug === s)?.nombre || s);
  if (!quitadas.length) return mejor;
  const habla = (t) => quitadas.some((n) => t.toLowerCase().includes(n.toLowerCase().split(' ')[0]));
  return { ...mejor, quitadas, cuidados: mejor.cuidados.filter((c) => !habla(c)) };
}

/** Avisos que no dependen de la IA. */
export function avisos(p, r, cuenta) {
  const a = [];
  if (sobreEstructura(r)) {
    if (p.suelo?.tipo === 'cesped_natural') a.push('El césped natural con su tierra pesa mucho. Sobre una terraza, un técnico tiene que comprobar antes la estructura y la impermeabilización.');
    if (p.suelo?.tipo === 'grava') a.push('Una capa de 5 cm de grava pesa unos 80 kg por metro cuadrado. Sobre una terraza, un técnico tiene que comprobar antes la estructura.');
    if (cuenta.pesoMayor >= 100) a.push(`Cada recipiente grande pesa unos ${cuenta.pesoMayor} kg con la tierra mojada. Pregunta a un técnico antes de ponerlos en una terraza.`);
    const porMetro = cuenta.peso / Math.max(1, superficie(r));
    if (cuenta.peso >= 60) a.push(`Con la tierra mojada son unos ${cuenta.peso} kg. ${porMetro > 45 ? 'Es bastante para este espacio: consulta con un técnico antes de montarlo y ' : ''}${porMetro > 45 ? 'reparte' : 'Reparte'} las macetas junto a las paredes, no en el centro.`);
    if (p.conjuntos.some((c) => c.zona === 'borde')) a.push('Las macetas del borde, siempre por dentro de la barandilla y bien sujetas si hace viento.');
  }
  if (p.quitadas?.length) a.push(`Para no pasar del presupuesto he dejado fuera: ${p.quitadas.join(', ').toLowerCase()}.`);
  if (r.convive.some((c) => c !== 'nadie')) a.push('Solo he usado plantas que constan como seguras para perros y gatos. Aun así, que nadie se las coma, y ante la duda pregúntanos.');
  return a;
}

/** Cambia cuando cambia lo que se ve: sirve para saber si una imagen ya no corresponde al diseño. */
export function huella(p) {
  const t = JSON.stringify([p.estilo, !!p.luz, p.suelo && [p.suelo.tipo, p.suelo.m2], p.conjuntos.map((c) => [c.zona, c.tamano, c.estilo || '', c.repeticiones, c.plantas.map((x) => [x.especie, x.unidades])])]);
  let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
