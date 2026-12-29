// El historial de una planta, en calendario. Solo cuentas: la pantalla está en Historial.jsx.
import { diasEntre } from './cuidados.js';
import { problemaDe } from './sintomas.js';

export const ICONO = { riego: '💧', humeda: '✋', abono: '🌱', maceta: '🪴', poda: '✂️', frio: '❄️', mirada: '👀', sintoma: '🩺', especie: '🔄', hecho: '✅', foto: '📷', sitio: '🏠', baja: '👋', alta: '⭐' };
const IMPORTA = ['riego', 'maceta', 'abono', 'sintoma', 'hecho', 'poda', 'frio', 'foto', 'humeda', 'mirada', 'sitio', 'alta', 'baja', 'especie'];
const TEXTO = { riego: 'Regada', humeda: 'Tierra húmeda, sin regar', abono: 'Abonada', maceta: 'Cambio de maceta', poda: 'Podada', frio: 'Protegida del frío', sitio: 'Cambio de sitio', foto: 'Foto analizada', baja: 'Baja', hecho: 'Hecho lo recomendado' };
const COMO = { bien: 'Iba bien', regular: 'Regular', mal: 'Mal' };

/** Un apunte de la base de datos, listo para enseñar. */
function apunte(h, especies) {
  const base = { id: h.id, dia: h.dia, hora: h.created_at ? new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(new Date(h.created_at)) : '', de: h.customer_id || null, detalle: h.nota || '' };
  if (h.que === 'sintoma') {
    if (h.respuesta === 'hecho') return { ...base, que: 'hecho', texto: TEXTO.hecho };
    if (h.respuesta?.startsWith('especie-')) { const e = especies.find((x) => `especie-${x.slug}` === h.respuesta); return { ...base, que: 'especie', texto: 'Cambiaste qué planta es', detalle: e ? `Antes: ${e.nombre}` : '' }; }
    const p = problemaDe(h.respuesta); return { ...base, que: 'sintoma', texto: p ? p.sintoma : 'Revisaste un problema', detalle: p ? p.causa : '' };
  }
  if (h.que === 'mirada') return { ...base, que: 'mirada', texto: COMO[h.respuesta] || 'La miraste' };
  if (h.que === 'maceta' && h.respuesta === 'no hace falta') return { ...base, que: 'maceta', texto: 'La maceta aún le vale' };
  return { ...base, que: h.que, texto: TEXTO[h.que] || h.que };
}
/** Todos los apuntes, el más reciente primero. Lo repetido el mismo día sale una vez. Añade cuándo llegó a casa. */
export function prepararHistorial(hechos, planta, especies = []) {
  const vistos = new Set(); const lista = [];
  for (const h of hechos) { const a = apunte(h, especies); const clave = `${a.dia} ${a.que} ${a.texto} ${a.de}`; if (a.que !== 'foto' && vistos.has(clave)) continue; vistos.add(clave); lista.push(a); }
  if (planta?.desde) lista.push({ id: 'alta', que: 'alta', dia: planta.desde, texto: planta.compra ? 'Comprada en Selva' : 'Apuntada en Mi Selva', hora: '', de: null, detalle: '' });
  return lista.sort((a, b) => b.dia.localeCompare(a.dia) || b.hora.localeCompare(a.hora));
}
/** Las semanas de un mes ('2026-12'), de lunes a domingo; null en los huecos. */
export function semanasDe(mes) {
  const [a, m] = mes.split('-').map(Number); const n = new Date(Date.UTC(a, m, 0)).getUTCDate(); const hueco = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  const celdas = [...Array(hueco).fill(null), ...Array.from({ length: n }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`)]; while (celdas.length % 7) celdas.push(null);
  return Array.from({ length: celdas.length / 7 }, (_, i) => celdas.slice(i * 7, i * 7 + 7));
}
export const otroMes = (mes, n) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); };
/** Los dibujos de un día: como mucho dos, lo más importante primero. */
export const dibujosDe = (lista, dia) => [...new Set(lista.filter((a) => a.dia === dia).map((a) => a.que))].sort((a, b) => IMPORTA.indexOf(a) - IMPORTA.indexOf(b)).slice(0, 2).map((q) => ICONO[q]);
/** «Regada 3 veces este mes, cada 8 días más o menos». */
export function resumenRiego(lista, mes) {
  const dias = [...new Set(lista.filter((a) => a.que === 'riego').map((a) => a.dia))].sort(); const n = dias.filter((d) => d.startsWith(mes)).length;
  const media = dias.length >= 3 ? Math.round(diasEntre(dias[0], dias.at(-1)) / (dias.length - 1)) : null;
  return { veces: n, cada: media, ultimo: dias.at(-1) || null };
}
