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

/** Avisa por email al pasar del 50, el 80 y el 100 % del tope. Una vez cada uno al año, y nunca rompe la petición del cliente. */
export async function avisarGasto(supabase) {
  try {
    const g = await leerGasto(supabase);
    const { data: a } = await supabase.from('diseno_ajustes').select('avisos').single();
    const pct = avisoPendiente(g, a?.avisos || []); if (!pct) return null;
    // Se apunta antes de enviar y solo si nadie lo ha cambiado entretanto: así dos peticiones a la vez no mandan dos emails.
    const { data: mio } = await supabase.from('diseno_ajustes').update({ avisos: [...a.avisos, `${g.anio}-${pct}`] }).eq('id', true).eq('avisos', `{${a.avisos.join(',')}}`).select('id');
    if (!mio?.length) return null;
    const { asunto, texto } = textoAviso(g, pct);
    if (!process.env.RESEND_API_KEY) { console.error('[gasto] sin RESEND_API_KEY:', asunto); return pct; }
    await Promise.all(ADMIN_EMAILS.map(async (to) => {
      const res = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL || 'Selva Garden <onboarding@resend.dev>', to: [to], subject: asunto, text: texto }) });
      if (!res.ok) console.error('[gasto] email:', res.status, (await res.text()).slice(0, 200));
    }));
    return pct;
  } catch (e) { console.error('[gasto] aviso:', e.message); return null; }
}
