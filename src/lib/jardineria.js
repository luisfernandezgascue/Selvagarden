// Servicio de jardinería: a dónde llegamos, cuánto se tarda, qué cuesta y qué huecos hay. Sin conexión: lo usan la app y el servidor.
import { PUEBLOS } from './jardineria-pueblos.js';

// ─── A dónde llegamos ───
export const RADIO_CERCA = 15; export const RADIO = 30; // km en línea recta desde la tienda
/** Minutos de coche, solo ida. Por carretera se hace un 30 % más que en línea recta; los primeros 10 km, a ritmo de ciudad. Estimado: se corrige con los viajes reales. */
export function minutosViaje(km) { const c = km * 1.3; return Math.max(10, Math.ceil((4 + Math.min(c, 10) * 1.4 + Math.max(c - 10, 0) * 0.85) / 5) * 5); }
export const pueblosDe = (cp) => (PUEBLOS[String(cp || '').trim()] || []).map(([nombre]) => nombre);
/** null si no llegamos. zona: 'cerca' o 'lejos'. */
export function zonaDe(cp, pueblo) {
  const km = PUEBLOS[String(cp || '').trim()]?.find(([n]) => n === pueblo)?.[1]; if (km === undefined || km > RADIO) return null;
  return { km, viaje: minutosViaje(km), zona: km <= RADIO_CERCA ? 'cerca' : 'lejos' };
}

// ─── Cuánto se tarda ───
export const CESPED = { nada: ['No hay', 0], poco: ['Una parte pequeña', 0.25], mitad: ['La mitad', 0.5], casi_todo: ['Casi todo', 0.8] };
export const ESTADOS_JARDIN = { cuidado: ['Cuidado', 'Se arregla cada pocas semanas', 1], normal: ['Normal', 'Hace un mes o dos', 1.15], descuidado: ['Descuidado', 'Hace más de tres meses', 1.4], abandonado: ['Abandonado', 'Hace más de un año', null] };
export const ALTURAS = { bajo: ['Hasta 1,80 m', 1], alto: ['De 1,80 a 2,50 m', 1.6], escalera: ['Más de 2,50 m', null] };
export const VISITA_MIN = 90; export const SERVICIO_MIN = 120; export const SERVICIO_MAX = 480;
// Una persona con cortacésped autopropulsado y cortasetos. Fuentes y margen de error: claude/Plan_Servicios_Jardineria.md.
export const RITMOS = { cesped: 500, borde: 300, macizo: 60, suelo: 600, seto: 20, fijo: 20 }; // m²/h, m/h, m²/h, m²/h, m/h y minutos por visita

/**
 * jardin: { m2, cesped, seto (metros que hay que recortar), altura, estado }. factor: corrección con los servicios ya hechos.
 * Devuelve { minutos, partes } o { visita: motivo } si antes hay que verlo.
 */
export function calcularTiempo({ m2, cesped = 'mitad', seto = 0, altura = 'bajo', estado = 'normal' }, factor = 1) {
  const ritmo = ESTADOS_JARDIN[estado][2]; const alto = ALTURAS[altura][1];
  if (ritmo === null) return { visita: 'Un jardín abandonado hay que verlo antes de calcularlo.' };
  if (seto > 0 && alto === null) return { visita: 'Un seto de más de 2,50 m hay que verlo antes: puede necesitar andamio.' };
  const hierba = m2 * CESPED[cesped][1]; const resto = m2 - hierba; // del resto, la mitad plantada y la mitad suelo
  const partes = {
    cesped: hierba / RITMOS.cesped * 60 + 5 * Math.sqrt(hierba) / RITMOS.borde * 60, // siega y bordes: el contorno de un césped alargado es unas 5 veces la raíz de su superficie
    macizos: resto / 2 / RITMOS.macizo * 60, suelo: resto / 2 / RITMOS.suelo * 60, seto: seto / RITMOS.seto * 60 * (alto || 1),
  };
  const calculado = (Object.values(partes).reduce((a, b) => a + b, 0) * ritmo + RITMOS.fijo) * factor;
  if (calculado > SERVICIO_MAX) return { visita: 'Es un trabajo de más de un día: lo vemos antes y te damos un precio cerrado.' };
  return { minutos: Math.max(SERVICIO_MIN, Math.ceil(calculado / 30) * 30), calculado: Math.round(calculado), partes };
}
export const textoMinutos = (min) => { const h = Math.floor(min / 60); const m = min % 60; return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ') || '0 min'; };

/** Precio con IVA, en euros enteros. t: los ajustes de la base de datos. */
export function precioDe(tipo, minutos, zona, t) {
  const lejos = zona === 'lejos'; if (tipo === 'visita') return Number(lejos ? t.visita_lejos : t.visita_cerca);
  return Math.round(minutos / 60 * Number(t.hora) + Number(lejos ? t.salida_lejos : t.salida_cerca));
}
/** La reserva de cada cita: lo que vale ir hasta allí y el tiempo de quien va. Va dentro del precio. */
export const reservaDe = (zona, t, precio) => Math.min(precioDe('visita', VISITA_MIN, zona, t), precio);
/** La visita ya hecha se descuenta del trabajo que salga de ella, si se pide antes de estos días y en el mismo sitio. */
export const DIAS_DESCUENTO = 90;
const mismo = (x) => [x?.cp, x?.pueblo, x?.direccion].map((v) => String(v || '').trim().toLowerCase()).join('|');
/** visitas: firmadas y sin descontar todavía. Devuelve { id, importe } o null. */
export function descuentoDe(tipo, j, visitas = [], ahora = Date.now()) {
  if (tipo !== 'servicio') return null; const v = visitas.find((x) => mismo(x.jardin) === mismo(j) && Number(x.importe) > 0 && ahora - new Date(x.firmado_el) < DIAS_DESCUENTO * 86400000); return v ? { id: v.id, importe: Number(v.importe) } : null;
}
/** Cuánto se desvía lo real de lo calculado. Con menos de cinco servicios no dice nada. */
export function desviacion(hechos) {
  const r = hechos.filter((h) => h.calculado > 0 && h.reales > 0).map((h) => h.reales / h.calculado).sort((a, b) => a - b); if (r.length < 5) return null;
  const m = r.length >> 1; return { servicios: r.length, factor: Math.round((r.length % 2 ? r[m] : (r[m - 1] + r[m]) / 2) * 100) / 100 };
}

// ─── Calendario, siempre en hora de Madrid ───
const partesMadrid = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
export function enMadrid(cuando) { const p = Object.fromEntries(partesMadrid.formatToParts(new Date(cuando)).map((x) => [x.type, x.value])); return { dia: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) }; }
/** El instante que corresponde a ese día y minuto en Madrid, también con el cambio de hora. */
export function instante(dia, min) { const base = Date.parse(`${dia}T00:00:00Z`) + min * 60000; const m = enMadrid(base); return new Date(base - (Date.parse(`${m.dia}T00:00:00Z`) + m.min * 60000 - base)); }
export const sumarDias = (dia, n) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const horaTexto = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
export const diaTexto = (dia, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-ES', { ...o, timeZone: 'UTC' });
const diaSemana = (dia) => new Date(`${dia}T12:00:00Z`).getUTCDay() || 7; // 1 lunes, 7 domingo

/** A qué hora acaba un trabajo que empieza en ese minuto: si pisa la comida, se alarga lo que dura la comida. */
export const finDe = (ini, minutos, a) => (ini < a.comida_fin && ini + minutos > a.comida_ini ? ini + minutos + a.comida_fin - a.comida_ini : ini + minutos);
/**
 * Huecos libres: [{ dia, horas: [{ min, inicio, fin }] }]. ocupados: [{ jardinero, desde, hasta }] con el viaje dentro.
 * jardineros: [{ id, dias, abre, cierra, ausencias: [{ desde, hasta }] }]. Lo que un jardinero no tenga puesto es lo general.
 * Cada cita reserva el viaje de ida y el de vuelta. Las de lejos solo van en sus días, para juntarlas.
 */
export function huecos({ minutos, viaje, zona, ajustes: a, cerrados = [], ocupados = [], jardineros, ahora = Date.now() }) {
  const desde = +new Date(ahora) + a.antelacion_h * 3600000; const hoy = enMadrid(ahora).dia; const r = []; if (!jardineros.length) return r;
  const abre = (j) => j.abre ?? a.abre; const cierra = (j) => j.cierra ?? a.cierra; const primera = Math.min(...jardineros.map(abre)); const ultima = Math.max(...jardineros.map(cierra));
  for (let n = 0; n <= a.dias_vista; n++) {
    const dia = sumarDias(hoy, n); const d = diaSemana(dia); if (cerrados.includes(dia) || (zona === 'lejos' && !a.dias_lejos.includes(d))) continue;
    const trabajan = jardineros.filter((j) => (j.dias || a.dias).includes(d) && !(j.ausencias || []).some((x) => x.desde <= dia && x.hasta >= dia)); const horas = [];
    for (let min = primera; min < ultima && trabajan.length; min += 30) {
      if (min >= a.comida_ini && min < a.comida_fin) continue;
      const acaba = finDe(min, minutos, a); if (acaba > ultima) break;
      const ini = +instante(dia, min); const fin = +instante(dia, acaba); if (ini < desde) continue;
      const libre = trabajan.some((j) => min >= abre(j) && acaba <= cierra(j) && !ocupados.some((o) => o.jardinero === j.id && +new Date(o.desde) < fin + viaje * 60000 && +new Date(o.hasta) > ini - viaje * 60000));
      if (libre) horas.push({ min, inicio: new Date(ini).toISOString(), fin: new Date(fin).toISOString() });
    }
    if (horas.length) r.push({ dia, horas });
  }
  return r;
}

// ─── El recorrido de un servicio ───
export const PASOS = ['solicitado', 'aceptado', 'de_camino', 'en_casa', 'en_marcha', 'terminado', 'firmado'];
export const ESTADOS = { solicitado: 'Solicitado', aceptado: 'Aceptado', de_camino: 'De camino', en_casa: 'En tu casa', en_marcha: 'Trabajando', terminado: 'Pendiente de tu firma', firmado: 'Terminado', rechazado: 'No aceptado', cancelado: 'Cancelado' };
/** De qué estado puede salir cada paso, y a cuál lleva. */
export const CAMBIOS = {
  aceptar: [['solicitado'], 'aceptado'], rechazar: [['solicitado'], 'rechazado'], camino: [['aceptado'], 'de_camino'], llegar: [['de_camino'], 'en_casa'], empezar: [['en_casa'], 'en_marcha'],
  terminar: [['en_marcha'], 'terminado'], firmar: [['terminado'], 'firmado'], cancelar: [['solicitado', 'aceptado', 'de_camino', 'en_casa'], 'cancelado'], mover: [['solicitado', 'aceptado'], 'solicitado'],
};
export const abierto = (s) => !['firmado', 'rechazado', 'cancelado'].includes(s.estado);
export const TAREAS = ['Siega del césped', 'Bordes', 'Recorte de setos', 'Desherbado', 'Poda ligera', 'Abonado', 'Revisión del riego', 'Plantación', 'Limpieza y retirada de restos', 'Medidas y fotos'];
/** En qué momento se puede subir cada foto. */
export const FASES = { antes: ['en_casa'], distinto: ['en_casa'], despues: ['en_marcha'] };
export const MAX_FOTOS = 12; // por fase
/** Qué puede no ser como decía la solicitud. */
export const DIFERENCIAS = ['Es más grande', 'Es más pequeño', 'Está más descuidado', 'Hay más seto o es más alto', 'Hay menos seto', 'Cuesta entrar o trabajar', 'Otra cosa'];
export const pendienteDeCambio = (s) => s.cambio?.decision === null;
/** Hasta cuándo puede el cliente cambiar o cancelar sin coste. */
export const HORAS_CAMBIO = 24;
export const puedeCambiar = (s, ahora = Date.now()) => ['solicitado', 'aceptado'].includes(s.estado) && +new Date(s.inicio) - ahora >= HORAS_CAMBIO * 3600000;

// ─── Cuándo se cobra la reserva si la cita no se hace ───
export const TARDE_MIN = 30; export const ESPERA_MIN = 15; export const DIAS_DESISTIR = 14; export const DIAS_RECLAMAR = 30;
/** Por qué cancela el equipo: [texto, ¿se cobra?]. */
export const CAUSAS = { ausente: ['No hay nadie, o no se puede entrar', true], cliente: ['El cliente no quiere seguir', true], tiempo: ['Llueve, hiela o hace mucho viento', false], nosotros: ['No podemos ir, o nos falta algo', false] };
/** Lo mide la app: la hora acordada contra la hora a la que el jardinero dice que ha llegado. Si no ha llegado, contra ahora. */
export const llegamosTarde = (s, ahora = Date.now()) => ['aceptado', 'de_camino', 'en_casa'].includes(s.estado) && (s.llegado_el ? +new Date(s.llegado_el) : +ahora) - new Date(s.inicio) > TARDE_MIN * 60000;
export const esperaCumplida = (s, ahora = Date.now()) => s.estado === 'en_casa' && +ahora - new Date(s.llegado_el) >= ESPERA_MIN * 60000;
/** Lo que se cobra al cancelar, en euros. Antes de salir, los 14 días de la ley mandan sobre la regla de las 24 horas. */
export function cobroDe(s, causa, ahora = Date.now()) {
  if (!CAUSAS[causa]?.[1] || llegamosTarde(s, ahora) || s.estado === 'solicitado') return 0;
  if (s.estado === 'aceptado' && (+new Date(s.inicio) - ahora >= HORAS_CAMBIO * 3600000 || ahora - new Date(s.pedido_el) < DIAS_DESISTIR * 86400000)) return 0;
  return Number(s.reserva);
}
/** El cliente cancela solo desde la app con 24 horas, o cuando no hemos llegado a la hora. */
export const puedeCancelar = (s, ahora = Date.now()) => puedeCambiar(s, ahora) || (['aceptado', 'de_camino'].includes(s.estado) && llegamosTarde(s, ahora));
/** Faltas nuestras: con cualquiera de ellas, la reserva no se cobra. Son hechos que se pueden comprobar. */
export const FALTAS = {
  tarde: `Llegamos más de ${TARDE_MIN} minutos tarde`, no_vamos: 'No vamos, o cancelamos nosotros', equipo: 'Nos falta una máquina o se rompe, y no podemos hacer el trabajo', precio: 'Te pedimos más de lo que aceptaste, o empezamos sin tu permiso',
  trato: 'Te insultamos, te gritamos o te faltamos al respeto', dano: 'Causamos un daño en tu casa o en tu jardín', trabajo: 'No hacemos lo que dice el parte',
};
export const puedeReclamar = (s, ahora = Date.now()) => !s.reclamacion && ((s.estado === 'cancelado' && Number(s.retenido) > 0) || s.estado === 'firmado') && ahora - new Date(s.cerrado_el) < DIAS_RECLAMAR * 86400000;
/** El dinero que falta por mover a mano mientras la app no cobra: { que: 'cobrar' | 'devolver', importe } o null. */
export function dineroPendiente(s) {
  if (s.estado === 'firmado' && s.tipo === 'visita' && s.reserva_estado === 'pendiente' && !s.reclamacion && Number(s.importe) > 0) return { que: 'cobrar', importe: Number(s.importe) };
  if (s.estado === 'firmado') return s.reclamacion?.favor && s.reserva_estado === 'pagada' ? { que: 'devolver', importe: Number(s.reserva) } : null; // el parte firmado no se toca: solo se devuelve
  if (s.estado !== 'cancelado') return null; const cobra = Number(s.retenido) > 0;
  if (cobra && s.reserva_estado === 'pendiente' && !(s.reclamacion && !s.reclamacion.resuelta_el)) return { que: 'cobrar', importe: Number(s.retenido) }; if (!cobra && s.reserva_estado === 'pagada') return { que: 'devolver', importe: Number(s.reserva) }; return null;
}

/** Lo gastado, por meses: [{ mes: '2027-05', total, servicios }], el más reciente primero. Solo lo firmado. */
export function gastoPorMes(servicios) {
  const m = new Map();
  for (const s of servicios) if (s.estado === 'firmado') { const k = enMadrid(s.inicio).dia.slice(0, 7); const x = m.get(k) || { mes: k, total: 0, servicios: 0 }; x.total += Math.round(Number(s.importe) * 100); x.servicios++; m.set(k, x); }
  return [...m.values()].map((x) => ({ ...x, total: x.total / 100 })).sort((a, b) => b.mes.localeCompare(a.mes));
}

// ─── Condiciones y parte de trabajo ───
// BORRADOR: lo tiene que revisar el abogado. Si cambia el texto, cambiar también la versión: cada cita guarda la que aceptó el cliente.
export const CONDICIONES_VERSION = '2027-01-2-borrador';
const enEuros = (n) => `${Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 })}\u00a0€`;
export const condicionesDe = (reserva) => [
  'El precio incluye la mano de obra, el desplazamiento y el IVA. No incluye plantas ni materiales.',
  `Cada cita lleva una reserva de ${enEuros(reserva)}: es lo que vale ir hasta allí y el tiempo de quien va. Está dentro del precio, no es un pago de más. Antes de ir te decimos cómo pagarla.`,
  `Si es una visita y en ${DIAS_DESCUENTO} días nos pides el trabajo, te la descontamos.`,
  `Puedes cambiar o cancelar gratis hasta ${HORAS_CAMBIO} horas antes. Después, la reserva no se devuelve. Tampoco si no hay nadie a los ${ESPERA_MIN} minutos de llegar, o si decides no seguir con el jardinero ya en tu casa.`,
  'No pagas la reserva si la falta es nuestra. Son las que tienes en la lista de abajo.',
  `Por ley tienes ${DIAS_DESISTIR} días desde que reservas para echarte atrás sin dar motivos. Si nos pides ir antes y ya hemos salido, pagas solo la parte hecha: la reserva.`,
  'El precio es para el jardín que has descrito. Si al llegar es distinto, te enseñamos fotos y el precio nuevo antes de empezar, y decides tú.',
  'Si llueve, hiela o hace mucho viento, buscamos otro día sin coste.',
  'Hacemos fotos del jardín antes y después del trabajo. Las ves tú en la app y las guarda nuestro equipo.',
  'No hacemos talas, trabajos en altura ni tratamientos con fitosanitarios.',
  'Al terminar, firmas el parte con lo que se ha hecho y te lo mandamos a tu correo.',
];
/** Si el servicio cae dentro de los 14 días de desistimiento, el cliente tiene que pedirlo expresamente (art. 98.8 de la ley de consumidores). */
export const pideInicio = (inicio, ahora = Date.now()) => +new Date(inicio) - ahora < 14 * 86400000;
export const textoConformidad = (importe, presupuesto = false) => (presupuesto ? 'He visto el trabajo descrito en este parte y estoy conforme con él. Su precio es el del presupuesto que acepté.' : `He visto el trabajo descrito en este parte y estoy conforme con él y con su precio, ${Number(importe).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\u00a0€ con IVA.`);
