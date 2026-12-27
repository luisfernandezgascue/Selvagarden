// Cuánto cuesta la IA de «Diseña tu espacio», el tope al año y el aviso por email al equipo. Todo en dólares, como lo cobran.
import { ADMIN_EMAILS } from '../../src/lib/admin.js';

const POR_MILLON = { // entrada, salida
  'claude-sonnet-5-6': [2, 10], 'microsoft/mai-image-2.7-flash': [1.75, 10], 'microsoft/mai-image-2.7': [5, 34],
};
const SI_NO_SE_SABE = 0.07; // por lo alto, para que el tope nunca se quede corto

/** Coste de una petición a partir de lo que dice el proveedor que ha consumido. */
export function coste(modelo, uso) {
  const p = POR_MILLON[modelo]; const entra = (uso?.input_tokens || 0) + (uso?.cache_creation_input_tokens || 0) + (uso?.cache_read_input_tokens || 0);
  if (!p || !uso?.output_tokens) return SI_NO_SE_SABE;
  return Math.round((entra * p[0] + uso.output_tokens * p[1])) / 1e6;
}

export const anioDe = (fecha) => Number(new Intl.DateTimeFormat('es-ES', { year: 'numeric', timeZone: 'Europe/Madrid' }).format(fecha));

export async function leerGasto(supabase) {
  const anio = anioDe(new Date());
  const { data, error } = await supabase.rpc('resumen_disenos', { anio });
  if (error) throw new Error(`gasto: ${error.message}`);
  return { ...data, anio, coste: Number(data.coste), tope: Number(data.tope), lleno: Number(data.coste) >= Number(data.tope) };
}

/** El aviso más alto que toca y aún no se ha enviado. */
export const avisoPendiente = (g, enviados) => [100, 80, 50].find((p) => g.tope > 0 && g.coste >= (g.tope * p) / 100 && ![100, 80, 50].filter((q) => q >= p).some((q) => enviados.includes(`${g.anio}-${q}`)));

const n = (x, d = 0) => Number(x).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
export function textoAviso(g, pct) {
  const tasa = g.clientes ? (g.compradores / g.clientes) * 100 : 0;
  return {
    asunto: pct === 100 ? `Diseños de jardín: tope del año alcanzado (${n(g.tope)} $)` : `Diseños de jardín: vas por el ${pct} % del tope del año`,
    texto: `Gasto de inteligencia artificial en ${g.anio}: ${n(g.coste, 2)} $ de ${n(g.tope)} $.

Diseños hechos: ${n(g.disenos)}, de ${n(g.clientes)} clientes
Imágenes creadas: ${n(g.imagenes)}
Compraron después: ${n(g.compradores)} clientes (${n(tasa, 1)} %), por ${n(g.ventas, 2)} €

${pct === 100 ? 'La app ha dejado de crear diseños e imágenes nuevas. Los guardados se siguen viendo.' : 'Al llegar al 100 %, la app deja de crear diseños e imágenes nuevas.'}
Para ver el detalle o cambiar el tope: Yo, Administración, Diseños de jardín.`,
  };
}

/** Si este mes se ha pasado de la cantidad elegida y aún no se ha dicho. Si se cambia la cantidad, vuelve a avisar. */
export function avisoDelMes(g, limite, enviados, hoy = new Date()) {
  const mes = Number(new Intl.DateTimeFormat('es-ES', { month: 'numeric', timeZone: 'Europe/Madrid' }).format(hoy));
  const m = (g.meses || []).find((x) => x.mes === mes); const clave = `${g.anio}-mes${mes}-${Number(limite)}`;
  if (!m || !(limite > 0) || Number(m.coste) <= limite || enviados.includes(clave)) return null;
  const nombre = new Intl.DateTimeFormat('es-ES', { month: 'long', timeZone: 'Europe/Madrid' }).format(hoy);
  return { clave, asunto: `Diseños de jardín: en ${nombre} ya has pasado de ${n(limite)} $`,
    texto: `Gasto de inteligencia artificial en ${nombre}: ${n(m.coste, 2)} $. Pediste que te avisara al pasar de ${n(limite)} $.

Este mes: ${n(m.disenos)} diseños y ${n(m.imagenes)} imágenes
En lo que va de ${g.anio}: ${n(g.coste, 2)} $ de un tope de ${n(g.tope)} $
Compraron después: ${n(g.compradores)} de ${n(g.clientes)} clientes, por ${n(g.ventas, 2)} €

La app sigue funcionando: este aviso no corta nada.
Para cambiar la cantidad: Yo, Administración, Diseños de jardín.` };
}

async function enviar({ asunto, texto }) {
  if (!process.env.RESEND_API_KEY) { console.error('[gasto] sin RESEND_API_KEY:', asunto); return; }
  await Promise.all(ADMIN_EMAILS.map(async (to) => {
    const res = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL || 'Selva Garden <onboarding@resend.dev>', to: [to], subject: asunto, text: texto }) });
    if (!res.ok) console.error('[gasto] email:', res.status, (await res.text()).slice(0, 200));
  }));
}

/** Avisa por email al pasar del 50, el 80 y el 100 % del tope del año, y del límite del mes. Una vez cada uno, y nunca rompe la petición del cliente. */
export async function avisarGasto(supabase) {
  try {
    const g = await leerGasto(supabase);
    const { data: a, error } = await supabase.from('diseno_ajustes').select('avisos, aviso_mensual').single();
    if (error) throw new Error(error.message);
    const pct = avisoPendiente(g, a.avisos);
    const lista = [pct && { clave: `${g.anio}-${pct}`, ...textoAviso(g, pct) }, avisoDelMes(g, Number(a.aviso_mensual), a.avisos)].filter(Boolean);
    if (!lista.length) return [];
    // Se apunta antes de enviar y solo si nadie lo ha cambiado entretanto: así dos peticiones a la vez no mandan dos emails.
    const { data: mio } = await supabase.from('diseno_ajustes').update({ avisos: [...a.avisos, ...lista.map((x) => x.clave)] }).eq('id', true).eq('avisos', `{${a.avisos.join(',')}}`).select('id');
    if (!mio?.length) return [];
    for (const x of lista) await enviar(x);
    return lista.map((x) => x.clave);
  } catch (e) { console.error('[gasto] aviso:', e.message); return []; }
}

// ─── Fotos con IA (Diagnosticar e Inspirar Ramo): tope al mes ───
const QUE_PASA = {
  50: 'No cambia nada para los clientes.',
  80: 'Para ahorrar, las fotos se mandan más pequeñas y quien vive fuera de Navarra y no ha comprado tiene una al mes.',
  100: 'Desde ahora, solo pueden hacer fotos los clientes que ya han comprado. Los demás tienen la guía de síntomas, que no gasta.',
  150: 'Las fotos se han parado para todos hasta el día 1. La guía de síntomas sigue funcionando.',
};
export function textoAvisoFotos({ gasto, tope }, pct) {
  return { asunto: pct >= 150 ? 'Fotos con IA: paradas hasta el día 1' : `Fotos con IA: vas por el ${pct} % del tope del mes`,
    texto: `Gasto de este mes: ${n(gasto, 2)} $ de ${n(tope)} $.

${QUE_PASA[pct]}

Para subir el tope, bajarlo o pararlas: Yo, Administración, Fotos con IA.` };
}
export const escalonFotos = ({ gasto, tope }) => (tope > 0 ? [150, 100, 80, 50].find((p) => Number(gasto) >= (Number(tope) * p) / 100) : undefined);

/** Un email al pasar cada escalón, una vez por mes y tope. Nunca rompe la petición del cliente. */
export async function avisarFotos(supabase, g, { mandar = enviar, hoy = new Date() } = {}) {
  try {
    const pct = g && escalonFotos(g); if (!pct) return null;
    const mes = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'Europe/Madrid' }).format(hoy); const clave = `${mes}:${Number(g.tope)}:${pct}`;
    const { data: a, error } = await supabase.from('ia_ajustes').select('avisos').single();
    if (error) throw new Error(error.message);
    if (a.avisos.includes(clave)) return null;
    // Se apunta antes de enviar y solo si nadie lo ha cambiado entretanto: así dos fotos a la vez no mandan dos emails.
    const { data: mio } = await supabase.from('ia_ajustes').update({ avisos: [...a.avisos.slice(-20), clave] }).eq('id', true).eq('avisos', `{${a.avisos.map((x) => `"${x}"`).join(',')}}`).select('id');
    if (!mio?.length) return null;
    await mandar(textoAvisoFotos(g, pct)); return pct;
  } catch (e) { console.error('[gasto] aviso de fotos:', e.message); return null; }
}
