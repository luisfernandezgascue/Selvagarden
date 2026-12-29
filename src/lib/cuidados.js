// Qué le toca a cada planta y cuándo. Son reglas, sin IA: no cuestan nada y se pueden explicar.
import { planDe } from './sintomas.js';
// La app nunca manda regar por calendario: dice cuándo mirar la tierra y aprende de lo que contesta el cliente.

// ─── Fechas (siempre 'AAAA-MM-DD', sin horas, para que no bailen con el cambio de hora) ───
export const hoyISO = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const ms = (f) => Date.parse(`${f}T00:00:00Z`);
export const sumar = (f, dias) => new Date(ms(f) + dias * 864e5).toISOString().slice(0, 10);
export const diasEntre = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
const mesDe = (f) => Number(f.slice(5, 7));
/** «hoy», «mañana», «el lunes», «el 14 de enero» */
export function cuando(f, hoy) {
  const n = diasEntre(hoy, f);
  if (n <= 0) return 'hoy'; if (n === 1) return 'mañana';
  const d = new Date(ms(f));
  return `el ${d.toLocaleDateString('es-ES', n < 7 ? { weekday: 'long', timeZone: 'UTC' } : { day: 'numeric', month: 'long', timeZone: 'UTC' })}`;
}

// ─── Dónde vive ───
const PROVINCIAS = 'Álava,Albacete,Alicante,Almería,Ávila,Badajoz,Baleares,Barcelona,Burgos,Cáceres,Cádiz,Castellón,Ciudad Real,Córdoba,A Coruña,Cuenca,Girona,Granada,Guadalajara,Gipuzkoa,Huelva,Huesca,Jaén,León,Lleida,La Rioja,Lugo,Madrid,Málaga,Murcia,Navarra,Ourense,Asturias,Palencia,Las Palmas,Pontevedra,Salamanca,Santa Cruz de Tenerife,Cantabria,Segovia,Sevilla,Soria,Tarragona,Teruel,Toledo,Valencia,Valladolid,Bizkaia,Zamora,Zaragoza,Ceuta,Melilla'.split(',');
export const cpValido = (cp) => /^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/.test(cp || '');
export const provinciaDe = (cp) => (cpValido(cp) ? PROVINCIAS[Number(cp.slice(0, 2)) - 1] : null);
const SIN_HELADA = ['04', '07', '11', '29', '35', '38', '51', '52'];
const CALOR = { '04': 0.7, '06': 0.7, '10': 0.75, '11': 0.75, '13': 0.75, '14': 0.65, '18': 0.75, '21': 0.7, '23': 0.7, '29': 0.75, '30': 0.7, '41': 0.65, '45': 0.75, '03': 0.75, '46': 0.8, '12': 0.8, '07': 0.8, '28': 0.8, '50': 0.8, '02': 0.8, '25': 0.8 };

// ─── Cada cuántos días mirar la tierra ───
const VERANO = [0, 0, 0.25, 0.5, 0.75, 1, 1, 1, 0.75, 0.5, 0.25, 0]; // cuánto de verano tiene cada mes
const LUZ = { sol: 0.75, media: 1, sombra: 1.35 };
const MACETA = { pequena: 0.75, mediana: 1, grande: 1.3, suelo: 1.8 };
const SEGUN_AGUA = { poca: [28, 12], media: [11, 6], mucha: [6, 3] };
const deInterior = (e) => e?.frio === 'interior';
const acotar = (n, a, b) => Math.min(b, Math.max(a, n));

export function diasParaMirar(planta, { especie, zona, cp, fecha }) {
  const [inv, ver] = especie?.mirar_invierno ? [especie.mirar_invierno, especie.mirar_verano] : SEGUN_AGUA[planta.agua || especie?.agua || 'media'];
  const v = VERANO[mesDe(fecha) - 1];
  let dias = inv + (ver - inv) * v;
  if (zona) {
    dias *= LUZ[zona.luz] / LUZ[especie?.luz?.[0] || 'media'];
    if (zona.fuera && deInterior(especie)) dias *= 1 - 0.3 * v;      // fuera, en verano, se seca antes
    if (!zona.fuera && especie && !deInterior(especie)) dias *= 1 + 0.3 * v; // y dentro, después
    if (zona.fuera) dias *= 1 - (1 - (CALOR[cp?.slice(0, 2)] ?? 1)) * v;
    if (zona.fuera && zona.llueve && v <= 0.5) dias *= 1.5;
  }
  dias *= (MACETA[planta.maceta] ?? 1) * (Number(planta.ritmo) || 1);
  return acotar(Math.round(dias), 2, 60);
}

export function proximaTierra(planta, ctx) {
  if (planta.aplazado?.tierra) return planta.aplazado.tierra;
  if (!planta.ultimo_riego && !planta.compra) return planta.desde; // ya la tenía: no sabemos cuándo la regó, se mira hoy
  const desde = planta.ultimo_riego || planta.desde;
  return sumar(desde, diasParaMirar(planta, { ...ctx, fecha: ctx.hoy }));
}

// ─── Lo demás ───
const enMeses = (m, de, a) => (de <= a ? m >= de && m <= a : m >= de || m <= a);
export function tocaAbono(planta, { especie: e, hoy }) {
  if (!e?.abono_cada || planta.estado !== 'bien' || !enMeses(mesDe(hoy), e.abono_desde, e.abono_hasta)) return false;
  if (planta.aplazado?.abono > hoy) return false;
  if (planta.ultima_maceta && diasEntre(planta.ultima_maceta, hoy) < 45) return false; // la tierra nueva ya lleva
  return diasEntre(planta.ultimo_abono || planta.desde, hoy) >= (planta.ultimo_abono ? e.abono_cada : 45);
}
export function tocaMaceta(planta, { especie: e, hoy }) {
  if (!e?.maceta_cada || planta.maceta === 'suelo' || !enMeses(mesDe(hoy), 3, 5) || planta.aplazado?.maceta > hoy) return false;
  return diasEntre(planta.ultima_maceta || planta.desde, hoy) >= e.maceta_cada * 30;
}
export const enTemporadaDeHelada = (hoy, cp) => enMeses(mesDe(hoy), 11, 3) && !SIN_HELADA.includes(cp?.slice(0, 2));
export function peligroDeFrio(planta, { especie: e, zona, cp, hoy }) {
  return Boolean(zona?.fuera && ['protege', 'no_hiela', 'interior'].includes(e?.frio) && enTemporadaDeHelada(hoy, cp));
}
const proximaMirada = (p) => p.aplazado?.mirada || sumar(p.ultima_mirada || p.desde, p.ultima_mirada ? 30 : 14);

/** Si el sitio no le va, qué le pasa y qué hacer. Si le va, null. */
export function avisoDeSitio({ especie: e, zona }) {
  if (!e?.luz?.length || !zona || e.luz.includes(zona.luz)) return null;
  if (zona.luz === 'sol') return 'Aquí le da demasiado sol y se le pueden quemar las hojas. Apártala un poco o ponle una cortina.';
  if (zona.luz === 'sombra') return e.luz[0] === 'sol' ? 'Aquí le falta sol. Llévala al sitio más luminoso que tengas.' : 'Aquí le falta luz. Acércala a la ventana.';
  return 'Agradecería más sol. Si puedes, acércala a la ventana.';
}

/** Bien, a vigilar o en riesgo, siempre con el motivo. */
export function estadoDe(planta, ctx) {
  const curada = planta.estado !== 'bien' && Boolean(planta.aplazado?.cura); // ya se ha hecho lo recomendado: ahora toca esperar
  if (planta.estado === 'riesgo' && !curada) return { nivel: 'riesgo', motivo: planta.motivo || 'La viste mal' };
  const protegida = planta.aplazado?.frio && diasEntre(ctx.hoy, planta.aplazado.frio) > 30; // «más tarde» no es «ya está»
  if (peligroDeFrio(planta, ctx) && !protegida) return { nivel: 'riesgo', motivo: 'Una helada puede matarla' };
  if (curada) return { nivel: 'mejora', motivo: `Volvemos a mirarla ${cuando(planta.aplazado.mirada || ctx.hoy, ctx.hoy)}` };
  if (planta.estado === 'vigilar') return { nivel: 'vigilar', motivo: planta.motivo || 'La viste regular' };
  if (ctx.zona && avisoDeSitio(ctx)) return { nivel: 'vigilar', motivo: 'El sitio no le va del todo' };
  const pasados = diasEntre(proximaTierra(planta, ctx), ctx.hoy);
  if (planta.ultimo_riego && pasados > 10) return { nivel: 'vigilar', motivo: 'Hace tiempo que no miras la tierra' };
  return { nivel: 'bien', motivo: '' };
}

const TEXTO_FRIO = {
  protege: 'Las noches de helada, tápala o arrímala a la pared.',
  no_hiela: 'Métela dentro o en un sitio que no hiele hasta abril.',
  interior: 'Es de interior: métela en casa hasta la primavera.',
};

/** Todo lo que toca hoy, de más a menos urgente. La pantalla enseña tres. */
export function tareasDeHoy({ plantas, zonas = [], especies = [], cp, hoy }) {
  const tareas = [];
  for (const planta of plantas) {
    const especie = especies.find((e) => e.slug === planta.especie); const zona = zonas.find((z) => z.id === planta.zona_id);
    const ctx = { especie, zona, cp, hoy }; const poner = (tipo, orden, extra = {}) => tareas.push({ id: `${planta.id}-${tipo}`, tipo, orden, planta, ...extra });
    if (peligroDeFrio(planta, ctx) && !(planta.aplazado?.frio > hoy)) poner('frio', 0, { texto: TEXTO_FRIO[especie.frio] });
    if (!zona) { poner('sitio', 1); continue; } // sin saber dónde vive no se le pregunta nada más
    const mirada = proximaMirada(planta);
    if (planta.estado !== 'bien' && planta.aplazado?.mirada <= hoy) poner('mirada', 2);
    else if (planDe(planta) && !planta.aplazado?.cura && !(planta.aplazado?.pasos > hoy)) poner('cura', 2);
    const tierra = proximaTierra(planta, ctx);
    if (tierra <= hoy) poner('tierra', 3 - Math.min(diasEntre(tierra, hoy), 30) / 100);
    if (planta.estado === 'bien' && planta.ultimo_riego === hoy) continue; // la acaba de regar: hoy no se le pide nada más
    if (planta.estado === 'bien' && mirada <= hoy) poner('mirada', 4);
    if (tocaMaceta(planta, ctx)) poner('maceta', 5); else if (tocaAbono(planta, ctx)) poner('abono', 6);
  }
  // «¿Cómo la ves?» se pregunta de una en una, para no cansar.
  let miradas = 0;
  return tareas.sort((a, b) => a.orden - b.orden || a.planta.nombre.localeCompare(b.planta.nombre, 'es')).filter((t) => t.tipo !== 'mirada' || ++miradas <= 1);
}

/** Cuántas plantas distintas necesitan algo hoy. */
export const cuantasNecesitan = (tareas) => new Set(tareas.map((t) => t.planta.id)).size;
const PIDE = { frio: 'Protégela del frío', sitio: 'Dinos dónde vive', tierra: 'Mira la tierra hoy', mirada: 'Dinos cómo la ves', cura: 'Haz lo que le recomendamos', maceta: 'Mira si pide maceta', abono: 'Le toca abono' };
/** Lo que pide una planta, en pocas palabras, o null si está tranquila. Es lo que se pinta de naranja. */
export function loQuePide(planta, ctx, tareas) {
  const t = tareas.find((x) => x.planta.id === planta.id); const e = estadoDe(planta, ctx);
  if (e.nivel === 'riesgo') return { texto: e.motivo, hoy: Boolean(t) };
  if (t) return { texto: PIDE[t.tipo], hoy: true };
  return null; // «a vigilar» sin nada que hacer hoy no se pinta: si no, saldría naranja con «Todo al día»
}

/** Lo próximo de una planta, para su ficha y para «Todo al día». */
export function proximo(planta, ctx) {
  if (!ctx.zona) return { tipo: 'sitio', dia: ctx.hoy, texto: 'Dinos dónde vive' };
  const dia = proximaTierra(planta, ctx);
  return { tipo: 'tierra', dia: dia < ctx.hoy ? ctx.hoy : dia, texto: `Mirar la tierra ${cuando(dia, ctx.hoy)}` };
}

// ─── Lo que cambia con cada respuesta ───
const sin = (o, ...claves) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !claves.includes(k)));
/** Devuelve los campos de la planta que cambian y lo que se apunta en su historia. */
export function responder(planta, que, { hoy, respuesta, motivo, especie, zona, cp } = {}) {
  const ap = planta.aplazado || {}; const ritmo = Number(planta.ritmo) || 1;
  switch (que) {
    // Era otra planta: cambia la especie y lo aprendido con la anterior. Los riegos, las fotos y su estado se quedan.
    case 'especie': return { cambios: { especie: respuesta.especie || null, agua: respuesta.agua || null, nombre: respuesta.nombre, ritmo: 1, secas: 0, aplazado: sin(ap, 'tierra', 'frio', 'abono', 'maceta') }, hecho: { que: 'sintoma', respuesta: `especie-${planta.especie || 'otra'}` } };
    case 'riego': { // estaba seca, o la ha regado por su cuenta
      if (planta.ultimo_riego === hoy) return { cambios: { ultimo_riego: hoy }, hecho: null }; // ya estaba apuntado: pulsar otra vez no cuenta ni enseña nada
      const secas = (planta.secas || 0) + 1; // tres veces seguidas seca a la primera: se mira algo antes
      return { cambios: { ultimo_riego: hoy, secas: secas >= 3 ? 0 : secas, ritmo: secas >= 3 ? acotar(+(ritmo * 0.93).toFixed(2), 0.5, 2.5) : ritmo, aplazado: planDe(planta)?.regada && !ap.cura ? { ...sin(ap, 'tierra', 'pasos'), cura: hoy, mirada: sumar(hoy, 7) } : sin(ap, 'tierra') }, hecho: { que: 'riego', respuesta: respuesta || 'seca' } };
    }
    case 'humeda': {
      const dias = diasParaMirar(planta, { especie, zona, cp, fecha: hoy });
      return { cambios: { secas: 0, ritmo: acotar(+(ritmo * 1.12).toFixed(2), 0.5, 2.5), aplazado: { ...ap, tierra: sumar(hoy, acotar(Math.round(dias * 0.35), 2, 10)) } }, hecho: { que: 'humeda', respuesta: 'humeda' } };
    }
    case 'abono': return { cambios: { ultimo_abono: hoy, aplazado: sin(ap, 'abono') }, hecho: { que } };
    case 'maceta': return { cambios: { ultima_maceta: hoy, maceta: respuesta || planta.maceta, aplazado: { ...sin(ap, 'maceta', 'abono'), mirada: sumar(hoy, 10) } }, hecho: { que, respuesta } };
    case 'maceta_no': return { cambios: { aplazado: { ...ap, maceta: sumar(hoy, 330) } }, hecho: { que: 'maceta', respuesta: 'no hace falta' } };
    case 'frio': return { cambios: { aplazado: { ...ap, frio: `${Number(hoy.slice(0, 4)) + (mesDe(hoy) >= 11 ? 1 : 0)}-11-01` } }, hecho: { que } };
    case 'mirada': {
      const estado = { bien: 'bien', regular: 'vigilar', mal: 'riesgo' }[respuesta];
      return { cambios: { ultima_mirada: hoy, estado, motivo: estado === 'bien' ? null : (motivo || planta.motivo || null), aplazado: estado === 'bien' ? sin(ap, 'mirada', 'cura', 'pasos') : { ...sin(ap, 'cura', 'pasos'), mirada: sumar(hoy, 7) } }, hecho: { que, respuesta } };
    }
    case 'sintoma': return { cambios: { estado: planta.estado === 'riesgo' ? 'riesgo' : 'vigilar', motivo: (motivo || '').slice(0, 200) || null, aplazado: { ...sin(ap, 'cura', 'pasos'), mirada: sumar(hoy, 7) } }, hecho: { que, respuesta } };
    // Ha hecho lo recomendado: deja de estar en naranja y en una semana se le pregunta cómo sigue.
    case 'cura': return { cambios: { aplazado: { ...sin(ap, 'pasos'), cura: hoy, mirada: sumar(hoy, 7) } }, hecho: { que: 'sintoma', respuesta: 'hecho' } };
    case 'sitio': return { cambios: { zona_id: respuesta, aplazado: planta.zona_id ? { ...sin(ap, 'tierra', 'frio'), mirada: sumar(hoy, 7) } : ap }, hecho: planta.zona_id ? { que } : null };
    case 'luego': return { cambios: { aplazado: { ...ap, [motivo]: sumar(hoy, { frio: 3, mirada: 7, pasos: 2 }[motivo] || 14) } }, hecho: null };
    case 'baja': return { cambios: { baja_el: hoy, baja_por: respuesta }, hecho: { que, respuesta } };
    default: throw new Error(`No sé qué es «${que}»`);
  }
}

// ─── Buscar una planta por el nombre que usa cada uno ───
const llano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Letras de diferencia entre dos palabras: «strelizia» y «strelitzia», una. */
function distancia(a, b) {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const nueva = [i]; for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); fila = nueva; }
  return fila[b.length];
}
/** Las especies que encajan. «como» es el otro nombre por el que ha salido, para enseñarlo y para llamarla así. */
export function buscarEspecies(especies, texto) {
  const q = llano(texto); if (!q) return especies.map((especie) => ({ especie }));
  const exactas = especies.map((especie) => {
    if (llano(especie.nombre).includes(q)) return { especie, orden: llano(especie.nombre).startsWith(q) ? 0 : 2 };
    const como = (especie.otros_nombres || []).find((n) => llano(n).includes(q) || (q.length > 4 && q.includes(llano(n)))); // también «malangas»
    if (como) return { especie, como, orden: llano(como).startsWith(q) ? 1 : 3 };
    return llano(especie.botanico).includes(q) ? { especie, orden: 4 } : null;
  }).filter(Boolean).sort((a, b) => a.orden - b.orden);
  if (exactas.length || q.length < 5) return exactas;
  // Mal escrita: se admite una letra de diferencia, o dos si la palabra es larga.
  const palabras = q.split(/\s+/).filter((x) => x.length >= 5); const cerca = (n) => llano(n).split(/\s+/).some((x) => palabras.some((y) => distancia(x, y) <= (y.length >= 8 ? 2 : 1)));
  return especies.map((especie) => { if (cerca(especie.nombre)) return { especie }; const como = (especie.otros_nombres || []).find(cerca); return como ? { especie, como } : null; }).filter(Boolean);
}

// ─── De los pedidos a las plantas ───
const FLOR = ['ramos', 'centro-mesa', 'ramilletes', 'box'];
/** 'planta', 'flor' (flor cortada y ramos) u 'objeto' (macetas, abono, herramientas…). */
export function tipoDeProducto(p, etiqueta) {
  if (etiqueta?.tipo === 'planta') return 'planta';
  if (etiqueta) return 'objeto';
  const familia = p?.subfamily?.family?.slug; const sub = p?.subfamily?.slug;
  if (familia === 'plantas' || sub === 'plantas-arregladas') return 'planta';
  if (familia === 'flores' || FLOR.includes(sub)) return 'flor';
  return 'objeto';
}
export function macetaDe(p, etiqueta) {
  const cm = Number(etiqueta?.diametro_cm) || Number(/^P(\d+)$/.exec(p?.talla || '')?.[1]) || 0;
  return !cm ? 'mediana' : cm <= 12 ? 'pequena' : cm <= 24 ? 'mediana' : 'grande';
}
export const DIAS_FLORES = 14;
/** Las líneas de los pedidos, ya separadas: plantas para apuntar y flores de las últimas dos semanas. */
export function repartirPedidos(pedidos, productos, etiquetas, hoy) {
  const plantas = new Map(); const flores = new Map();
  for (const o of pedidos) {
    if (o.estado === 'cancelado' || !Array.isArray(o.items)) continue;
    const dia = hoyISO(new Date(o.created_at));
    for (const l of o.items.filter(Boolean)) {
      const p = productos.find((x) => x.id === l.product_id) || (l.sku && productos.find((x) => x.sku === l.sku));
      if (!p) continue;
      const et = etiquetas.find((x) => x.product_id === p.id); const tipo = tipoDeProducto(p, et); const n = Math.max(1, Math.round(Number(l.cantidad) || 1));
      if (tipo === 'planta') {
        const compra = `${o.id}:${p.id}`; const ya = plantas.get(compra);
        plantas.set(compra, { compra, product_id: p.id, producto: p, especie: et?.especie || null, unidades: Math.min(999, (ya?.unidades || 0) + n), maceta: macetaDe(p, et), desde: dia });
      } else if (tipo === 'flor' && diasEntre(dia, hoy) <= DIAS_FLORES && !flores.has(p.id)) flores.set(p.id, { producto: p, dia, dias: diasEntre(dia, hoy) });
    }
  }
  return { plantas: [...plantas.values()], flores: [...flores.values()] };
}
