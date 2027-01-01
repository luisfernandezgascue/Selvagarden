// Lo que el servicio de jardinería cuenta a cada uno: avisos al móvil, correos y el parte de trabajo.
import { createHash } from 'node:crypto';
import { FALTAS, condicionesDe, diaTexto, enMadrid, horaTexto, sumarDias, textoConformidad, textoMinutos } from '../../src/lib/jardineria.js';
import { euros } from '../../src/lib/precio.js';
import { avisarA, leer, mandar } from './push.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const cuando = (iso) => { const m = enMadrid(iso); return `${diaTexto(m.dia)} a las ${horaTexto(m.min)}`; };
export const que = (s) => (s.tipo === 'visita' ? 'La visita a tu jardín' : 'El servicio de jardinería');
export const numero = (s) => `SJ-${String(s.numero).padStart(4, '0')}`;

/** Lo que lee el cliente en cada paso. */
export const TEXTOS = {
  aceptado: (s) => ({ titulo: 'Cita confirmada', cuerpo: `${que(s)}: ${cuando(s.inicio)}.${Number(s.precio) > 0 ? ` ${euros(s.precio)}, con IVA.` : ''}` }),
  movido: (s) => ({ titulo: 'Hemos cambiado la hora', cuerpo: `${que(s)} pasa al ${cuando(s.inicio)}. Si no te va bien, cámbiala en la app.` }),
  rechazado: (s) => ({ titulo: 'No podemos ir ese día', cuerpo: s.motivo || 'Elige otro día en la app, por favor.' }),
  cancelado: (s) => ({ titulo: 'Cita cancelada', cuerpo: `${s.motivo || `${que(s)} del ${cuando(s.inicio)} queda cancelado.`} ${Number(s.retenido) > 0 ? `Se cobra la reserva, ${euros(s.retenido)}. Si no estás de acuerdo, dínoslo en la app.` : 'Sin coste.'}` }),
  resuelta: (s) => ({ titulo: s.reclamacion.favor ? 'Tienes razón: no pagas la reserva' : 'Hemos revisado tu reclamación', cuerpo: s.reclamacion.respuesta }),
  en_casa: () => ({ titulo: 'Ya estamos en tu casa', cuerpo: 'Miramos el jardín y empezamos.' }),
  distinto: (s) => ({ titulo: 'Tu jardín no es como lo describiste', cuerpo: s.cambio.precio === null ? 'Mira las fotos y dinos qué hacemos.' : `Mira las fotos. El precio sería ${euros(s.cambio.precio)}. Decides tú antes de empezar.` }),
  de_camino: (s) => ({ titulo: 'Vamos de camino', cuerpo: `Llegamos en unos ${s.viaje} minutos.` }),
  terminado: () => ({ titulo: 'Trabajo terminado', cuerpo: 'Mira lo que hemos hecho y firma el parte.' }),
  manana: (s) => ({ titulo: 'Mañana vamos a tu jardín', cuerpo: `A las ${horaTexto(enMadrid(s.inicio).min)}. Deja libre el acceso y, si puedes, una toma de agua.` }),
};
export const avisarCliente = (db, s, paso, enviar) => avisarA(db, s.customer_id, { ...TEXTOS[paso](s), n: 0, ir: 'jardineria', tag: 'jardin' }, enviar);
/** Al equipo: todos los administradores. */
export async function avisarEquipo(db, titulo, cuerpo, enviar) {
  try { for (const a of await leer(db.from('customers').select('id').eq('es_admin', true))) await avisarA(db, a.id, { titulo, cuerpo, n: 0, ir: 'agenda', tag: 'agenda' }, enviar); } catch (e) { console.error('[jardinería] equipo:', e.message); }
}
/** Al jardinero de una cita, si tiene cuenta en la app. */
export const avisarJardinero = async (db, jardinero, titulo, cuerpo, enviar) => (jardinero?.customer_id ? avisarA(db, jardinero.customer_id, { titulo, cuerpo, n: 0, ir: 'jornada', tag: 'jornada' }, enviar) : 0);
/** La víspera, con la pasada de las 9:00: a cada cliente su cita y a cada jardinero su día. Nunca la para. */
export async function recordarCitas(db, enviar = mandar, ahora = new Date()) {
  try {
    const manana = sumarDias(enMadrid(ahora).dia, 1); let n = 0;
    const citas = await leer(db.from('servicios_jardin').select('customer_id, jardinero_id, jardin, inicio, tipo, estado').eq('estado', 'aceptado').order('inicio').gte('inicio', `${sumarDias(manana, -1)}T12:00:00Z`).lte('inicio', `${sumarDias(manana, 1)}T12:00:00Z`));
    const suyas = citas.filter((s) => enMadrid(s.inicio).dia === manana); for (const s of suyas) if (await avisarCliente(db, s, 'manana', enviar)) n++;
    if (suyas.length) for (const j of await leer(db.from('jardineros').select('id, customer_id').eq('activo', true))) { const m = suyas.filter((s) => s.jardinero_id === j.id); if (m.length) await avisarJardinero(db, j, `Mañana, ${m.length} ${m.length === 1 ? 'cita' : 'citas'}`, `La primera, a las ${horaTexto(enMadrid(m[0].inicio).min)} en ${m[0].jardin.pueblo}.`, enviar); }
    return n;
  } catch (e) { console.error('[jardinería] víspera:', e.message); return 0; }
}

/** Lo que se firma. Se guarda tal cual, con una huella que demuestra que no ha cambiado. */
export function documentoDe(s, cliente, firmante, ahora, fotos = []) {
  const min = (iso) => horaTexto(enMadrid(iso).min);
  return {
    parte: numero(s), condiciones: s.condiciones, tipo: s.tipo, cliente: cliente.nombre, socio: cliente.numero_socio, direccion: `${s.jardin.direccion}, ${s.jardin.cp} ${s.jardin.pueblo}`,
    dia: enMadrid(s.empezado_el).dia, empezado: min(s.empezado_el), terminado: min(s.terminado_el), m2: s.jardin.m2, hecho: s.hecho, resumen: s.resumen || '', acordado: Number(s.precio), importe: Number(s.importe), ...(Number(s.descuento) > 0 && { descuento: Number(s.descuento) }), ...(s.reserva_estado === 'pagada' && { pagado: Number(s.reserva) }),
    ...(s.cambio && { cambio: { que: s.cambio.que, nota: s.cambio.nota, decision: s.cambio.decision, precio_pedido: Number(s.precio_pedido ?? s.precio) } }), fotos: ['antes', 'distinto', 'despues'].flatMap((f) => fotos.filter((x) => x.fase === f).map((x) => ({ fase: f, id: x.id }))),
    ...(s.presupuesto_id && { presupuesto: true }), conformidad: textoConformidad(s.importe, Boolean(s.presupuesto_id)), firmante: firmante.nombre, firmado_en: firmante.donde, firmado_el: ahora.toISOString(),
  };
}
export const huellaDe = (documento, firma) => createHash('sha256').update(JSON.stringify(documento)).update(firma).digest('hex');

const fila = (k, v) => `<tr><td style="padding:9px 0;color:#6B6B6B;font-size:14px;width:120px;vertical-align:top">${k}</td><td style="padding:9px 0;font-size:15px;color:#1A1A1A">${v}</td></tr>`;
export const marco = (titulo, dentro) => `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#F5F0E8;font-family:Helvetica,Arial,sans-serif"><table width="100%" cellpadding="0" cellspacing="0" style="padding:28px 14px"><tr><td align="center"><table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;padding:28px"><tr><td><p style="margin:0 0 4px;font-size:14px;color:#2D5A3D;font-weight:bold">Selva Garden</p><h1 style="margin:0 0 14px;font:600 26px/1.2 Georgia,serif;color:#1A1A1A">${titulo}</h1>${dentro}</td></tr></table></td></tr></table></body></html>`;
export function correoParte(d, huella) {
  const dentro = `<p style="font-size:15px;line-height:1.5;color:#1A1A1A">Hola, ${esc(d.cliente)}. Este es el resumen de lo que hemos hecho y que has firmado.</p>
<table width="100%" cellpadding="0" cellspacing="0">${fila('Parte', esc(d.parte))}${fila('Día', `${esc(diaTexto(d.dia, { day: 'numeric', month: 'long', year: 'numeric' }))}, de ${esc(d.empezado)} a ${esc(d.terminado)}`)}${fila('Dónde', esc(d.direccion))}${fila('Hecho', d.hecho.map(esc).join('<br>') || '–')}${d.resumen ? fila('Notas', esc(d.resumen).replace(/\n/g, '<br>')) : ''}${d.cambio ? fila('Cambio', `${esc(d.cambio.que)}. ${d.cambio.decision === 'acepta' ? `Aceptaste el precio nuevo; el primero era ${euros(d.cambio.precio_pedido)}.` : 'Se hizo lo que entraba en el precio reservado.'}`) : ''}${d.descuento ? fila('Visita', `Descontada: ${euros(d.descuento)}`) : ''}${fila('Importe', d.presupuesto ? 'El del presupuesto que aceptaste' : `<b>${euros(d.importe)}</b>, con IVA${d.pagado ? `. Ya has pagado ${euros(d.pagado)} con la reserva` : ''}`)}</table>${d.fotos?.length ? '<p style="font-size:14px;color:#6B6B6B;margin:12px 0 0">Las fotos de antes y después están en la app.</p>' : ''}
<p style="font-size:15px;line-height:1.5;color:#1A1A1A;margin:18px 0 8px">${esc(d.conformidad)}</p><img src="cid:firma" alt="Firma de ${esc(d.firmante)}" width="240" style="display:block;border-bottom:1px solid #C9CEC9"><p style="font-size:14px;color:#6B6B6B;margin:6px 0 0">${esc(d.firmante)}, ${esc(cuando(d.firmado_el))}</p>
<p style="font-size:12px;color:#6B6B6B;margin-top:22px;line-height:1.5">Este parte no es una factura. Huella del documento: ${esc(huella)}</p>`;
  return { asunto: `Tu parte de trabajo ${d.parte}`, html: marco('Trabajo terminado', dentro) };
}
export const correoCita = (s, cliente) => ({ asunto: `Cita confirmada: ${cuando(s.inicio)}`, html: marco('Cita confirmada', `<p style="font-size:15px;line-height:1.5;color:#1A1A1A">Hola, ${esc(cliente.nombre)}. ${que(s)} queda para el <b>${esc(cuando(s.inicio))}</b>.</p><table width="100%" cellpadding="0" cellspacing="0">${fila('Dónde', `${esc(s.jardin.direccion)}, ${esc(s.jardin.cp)} ${esc(s.jardin.pueblo)}`)}${fila('Duración', esc(textoMinutos(s.minutos)))}${fila('Precio', `${euros(s.precio)}, con IVA`)}</table><p style="font-size:15px;font-weight:bold;margin:18px 0 6px">Condiciones que has aceptado</p><ul style="font-size:14px;line-height:1.5;color:#1A1A1A;padding-left:18px;margin:0">${condicionesDe(s.reserva).map((c) => `<li>${esc(c)}</li>`).join('')}</ul><p style="font-size:15px;font-weight:bold;margin:18px 0 6px">Faltas nuestras: no pagas la reserva</p><ul style="font-size:14px;line-height:1.5;color:#1A1A1A;padding-left:18px;margin:0">${Object.values(FALTAS).map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`) });

/** true si ha salido. Nunca rompe lo que se estaba haciendo. */
export async function correo(a, { asunto, html }, firma, pdf) {
  const { RESEND_API_KEY, RESEND_FROM_EMAIL } = process.env; if (!RESEND_API_KEY || !a) { console.error('[jardinería] correo sin configurar'); return false; }
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: RESEND_FROM_EMAIL || 'Selva Garden <onboarding@resend.dev>', to: [a], subject: asunto, html, ...((firma || pdf) && { attachments: [firma && { filename: 'firma.png', content: firma.split(',')[1], content_id: 'firma' }, pdf && { filename: pdf.nombre, content: pdf.contenido }].filter(Boolean) }) }) });
    if (!r.ok) console.error('[jardinería] correo:', r.status, (await r.text()).slice(0, 200)); return r.ok;
  } catch (e) { console.error('[jardinería] correo:', e.message); return false; }
}
