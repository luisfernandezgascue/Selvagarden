// Proyectos de jardinería: ficha, presupuestos, facturas, horas, material y rentabilidad. Entra por api/servicios.js, que ya ha comprobado quién llama.
import { createHash, randomUUID } from 'node:crypto';
import { diaTexto, enMadrid, sumarDias } from '../../src/lib/jardineria.js';
import { CONDICIONES_PRESUPUESTO, ESTADOS_PROYECTO, FICHA, IVAS, MAX_LINEAS, PRESUPUESTO_VERSION, TIPOS_LINEA, baseLinea, caducado, numeroPresupuesto, numeroProyecto, paraCliente, rentabilidad, totales } from '../../src/lib/proyectos.js';
import { euros } from '../../src/lib/precio.js';
import { avisarEquipo, cuando, esc, marco } from './jardineria.js';
import { avisarA, leer } from './push.js';

const CUBO = 'proyectos'; const ABIERTOS = ['valorando', 'presupuestado', 'aceptado', 'en_curso'];
const P = 'font-size:15px;line-height:1.5;color:#1A1A1A';
export const correoPresupuesto = (d, cliente) => ({ asunto: `Tu presupuesto ${d.numero}: ${d.nombre}`, html: marco('Tu presupuesto', `<p style="${P}">Hola, ${esc(cliente.nombre)}. Este es el presupuesto de <b>${esc(d.nombre)}</b>. Puedes aceptarlo en la app, en «Un jardinero en tu casa», hasta el ${esc(diaTexto(d.vence))}.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#1A1A1A">${d.lineas.map((l) => `<tr><td style="padding:8px 0;border-bottom:1px solid #EEE">${esc(l.texto)}<br><span style="color:#6B6B6B">${esc(String(l.cantidad).replace('.', ','))} ${esc(l.unidad)} × ${euros(l.precio)}</span></td><td align="right" style="padding:8px 0;border-bottom:1px solid #EEE">${euros(baseLinea(l))}</td></tr>`).join('')}<tr><td style="padding:10px 0 2px">Base</td><td align="right">${euros(d.base)}</td></tr>${d.ivas.map((i) => `<tr><td>IVA ${i.tipo} %</td><td align="right">${euros(i.cuota)}</td></tr>`).join('')}<tr><td style="padding:6px 0"><b>Total</b></td><td align="right"><b>${euros(d.total)}</b></td></tr>${d.descuento ? `<tr><td>Visita ya pagada</td><td align="right">−${euros(d.descuento)}</td></tr><tr><td><b>A pagar</b></td><td align="right"><b>${euros(d.pagar)}</b></td></tr>` : ''}</table>${d.nota ? `<p style="${P}">${esc(d.nota).replace(/\n/g, '<br>')}</p>` : ''}<ul style="font-size:14px;line-height:1.5;color:#1A1A1A;padding-left:18px">${CONDICIONES_PRESUPUESTO.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`) });
export const correoFactura = (f, p, cliente) => ({ asunto: `Tu factura ${f.numero}`, html: marco('Tu factura', `<p style="${P}">Hola, ${esc(cliente.nombre)}. Te mandamos la factura <b>${esc(f.numero)}</b> de ${esc(p.nombre)}, por <b>${euros(f.total)}</b>. También la tienes en la app.</p>`) });

/** El proyecto de una cita: el que siga abierto en ese mismo jardín o, si no hay, uno nuevo. Así todo trabajo tiene su ficha. */
export async function proyectoDe(db, s) {
  if (s.proyecto_id) return s.proyecto_id; const j = s.jardin;
  const suyos = await leer(db.from('proyectos').select('id, sitio').eq('customer_id', s.customer_id).in('estado', ABIERTOS).order('creado_el', { ascending: false })); let id = suyos.find((p) => p.sitio.cp === j.cp && p.sitio.pueblo === j.pueblo && p.sitio.direccion === j.direccion)?.id;
  if (!id) [{ id }] = await leer(db.from('proyectos').insert({ customer_id: s.customer_id, jardin_id: s.jardin_id || null, nombre: `${s.tipo === 'visita' ? 'Jardín' : 'Mantenimiento'} en ${j.pueblo}`, sitio: j, estado: s.tipo === 'visita' ? 'valorando' : 'en_curso' }).select('id'));
  await leer(db.from('servicios_jardin').update({ proyecto_id: id }).eq('id', s.id).select('id')); return id;
}
/** Las horas de una cita, con el viaje de ida y vuelta. Se apuntan solas al terminar, o al cancelar con el viaje hecho. */
export async function apuntarHoras(db, s, jardinero, ahora) {
  if (!s.proyecto_id || !s.camino_el) return; const sitio = s.llegado_el ? Math.max(0, +new Date(s.terminado_el || ahora) - new Date(s.llegado_el)) / 60000 : 0; const horas = Math.round(Math.min(12 * 60, sitio + 2 * s.viaje) / 60 * 100) / 100;
  const { error } = await db.from('proyecto_costes').insert({ proyecto_id: s.proyecto_id, servicio_id: s.id, tipo: 'horas', automatico: true, texto: `${jardinero?.nombre || 'Jardinero'}, con ${2 * s.viaje} min de viaje`, cantidad: Math.max(0.01, horas), coste: jardinero?.coste_hora ?? null, dia: enMadrid(ahora).dia });
  if (error && error.code !== '23505') console.error('[proyectos] horas:', error.message); // ya apuntadas, o un fallo que no debe parar la cita
}
/** Lo que ve el cliente: presupuestos enviados y facturas. Sin costes ni notas internas. */
export async function deCliente(db, cliente) {
  const pr = await leer(db.from('proyectos').select('id, numero, nombre, estado').eq('customer_id', cliente).order('creado_el', { ascending: false }).limit(50)); if (!pr?.length) return []; const ids = pr.map((p) => p.id);
  const [pres, fac] = await Promise.all([leer(db.from('presupuestos').select('id, proyecto_id, estado, documento, vence, enviado_el, decidido_el').in('proyecto_id', ids).in('estado', ['enviado', 'aceptado', 'rechazado']).order('enviado_el', { ascending: false })), leer(db.from('proyecto_facturas').select('id, proyecto_id, numero, fecha, total, pagada_el').in('proyecto_id', ids).order('fecha', { ascending: false }))]);
  return pr.map((p) => ({ ...p, presupuestos: pres.filter((x) => x.proyecto_id === p.id), facturas: fac.filter((x) => x.proyecto_id === p.id) })).filter((p) => p.presupuestos.length || p.facturas.length);
}

export function accionesProyectos({ db, b, yo, ahora, no, texto, soloAdmin, delEquipo, enviar, escribir, libres, sitio, jardineros, visitasLibres, columnas }) {
  const hoy = enMadrid(ahora).dia; const id = (v) => texto(v, 40); const numero = (v, min, max, que) => { const n = Math.round(Number(v) * 100) / 100; if (v === '' || v === null || v === undefined || !(n >= min && n <= max)) no(400, `Revisa ${que}.`); return n; };
  const uno = async (tabla, x, que) => { const [r] = await leer(db.from(tabla).select('*').eq('id', id(x)).limit(1)); if (!r) no(404, `No encontramos ${que}.`); return r; };
  const proyecto = (x = b.proyecto) => uno('proyectos', x, 'ese proyecto'); const clienteDe = async (p) => (await leer(db.from('customers').select('id, nombre, email, numero_socio').eq('id', p.customer_id)))[0];
  const avisar = (p, titulo, cuerpo) => avisarA(db, p.customer_id, { titulo, cuerpo, n: 0, ir: 'jardineria', tag: `proyecto-${p.numero}` }, enviar);
  const leerLineas = (v) => { const l = Array.isArray(v) ? v : []; if (l.length > MAX_LINEAS) no(400, 'Son demasiadas líneas.'); return l.map((x) => { if (!Object.hasOwn(TIPOS_LINEA, x.tipo)) no(400, 'Revisa las líneas.'); const t = texto(x.texto, 160); if (!t) no(400, 'Hay una línea sin descripción.'); const iva = Number(x.iva); if (!IVAS.includes(iva)) no(400, 'Revisa el IVA.'); return { tipo: x.tipo, texto: t, cantidad: numero(x.cantidad, 0.01, 10000, `la cantidad de «${t}»`), unidad: texto(x.unidad, 6) || TIPOS_LINEA[x.tipo][1], precio: numero(x.precio, 0, 100000, `el precio de «${t}»`), iva }; }); };
  const existe = async (ruta) => { const corte = ruta.lastIndexOf('/'); const { data, error } = await db.storage.from(CUBO).list(ruta.slice(0, corte), { search: ruta.slice(corte + 1) }); if (error) throw new Error(error.message); return data.length > 0; };

  return {
    async proyectos() {
      soloAdmin(); const pr = await leer(db.from('proyectos').select('id, numero, nombre, estado, sitio, creado_el, cliente:customers(nombre), presupuestos(estado, total)').order('creado_el', { ascending: false }).limit(300));
      return { proyectos: pr.map(({ sitio: s, presupuestos: x, ...p }) => ({ ...p, pueblo: s.pueblo, total: (x.find((y) => y.estado === 'aceptado') || x.find((y) => y.estado === 'enviado'))?.total ?? null })) };
    },
    /** Todo lo de un trabajo en una pantalla: es donde se mira cuando hay una incidencia. */
    async proyecto() {
      soloAdmin(); const p = await proyecto(); const [cliente, citas, presupuestos, facturas, costes] = await Promise.all([clienteDe(p), leer(db.from('servicios_jardin').select(columnas).eq('proyecto_id', p.id).order('inicio')), leer(db.from('presupuestos').select('*').eq('proyecto_id', p.id).order('creado_el', { ascending: false })), leer(db.from('proyecto_facturas').select('*').eq('proyecto_id', p.id).order('fecha', { ascending: false })), leer(db.from('proyecto_costes').select('*').eq('proyecto_id', p.id).order('dia'))]);
      const fotos = citas.length ? await leer(db.from('servicio_fotos').select('id, servicio_id, fase, ruta').in('servicio_id', citas.map((s) => s.id)).eq('lista', true).order('created_at')) : []; const { data: enlaces, error } = fotos.length ? await db.storage.from('servicios').createSignedUrls(fotos.map((f) => f.ruta), 3600) : { data: [] }; if (error) throw new Error(error.message);
      const visitas = await visitasLibres(p.customer_id); const visita = visitas.find((v) => citas.some((s) => s.id === v.id)) || null;
      return { hoy, proyecto: p, cliente: { nombre: cliente.nombre, socio: cliente.numero_socio }, citas: citas.map((s) => ({ ...s, cambio: s.cambio && { ...s.cambio, firma: undefined } })), fotos: fotos.map((f, i) => ({ id: f.id, servicio: f.servicio_id, fase: f.fase, url: enlaces[i]?.signedUrl })).filter((f) => f.url), presupuestos, facturas: facturas.map(({ ruta, ...f }) => f), costes, visita: visita && { id: visita.id, importe: Number(visita.importe) }, jardineros: jardineros.map(({ id: j, nombre }) => ({ id: j, nombre })), rentabilidad: rentabilidad({ presupuestos, servicios: citas, costes, facturas }) };
    },
    async proyecto_guardar() {
      soloAdmin(); const p = await proyecto(); const r = {}; if (b.nombre !== undefined) { r.nombre = texto(b.nombre, 120); if (r.nombre.length < 2) no(400, 'Falta el nombre.'); }
      if (b.ficha) { r.ficha = {}; for (const [k, [, o]] of Object.entries(FICHA)) { const v = texto(b.ficha[k], 1000); if (v && (!o || o.includes(v))) r.ficha[k] = v; } }
      if (b.erp_numero !== undefined) r.erp_numero = texto(b.erp_numero, 20) || null; if (b.estado !== undefined) { if (!Object.hasOwn(ESTADOS_PROYECTO, b.estado)) no(400, 'No sé qué estado es ese.'); r.estado = b.estado; r.cerrado_el = ABIERTOS.includes(b.estado) ? null : ahora.toISOString(); }
      const { error } = await db.from('proyectos').update(r).eq('id', p.id).select('id'); if (error?.code === '23505') no(409, 'Ese número ya lo tiene otro proyecto.'); if (error) throw new Error(error.message); return { ok: true };
    },
    // ─── Presupuestos ───
    async presupuesto_guardar() {
      soloAdmin(); const p = await proyecto(); const lineas = leerLineas(b.lineas); const t = totales(lineas); const r = { lineas, nota: texto(b.nota, 1000) || null, dias: Math.round(numero(b.dias ?? 30, 1, 180, 'los días de validez')), base: t.base, iva: t.iva, total: t.total };
      const [x] = b.id ? await leer(db.from('presupuestos').update(r).eq('id', id(b.id)).eq('proyecto_id', p.id).eq('estado', 'borrador').select('id')) : await leer(db.from('presupuestos').insert({ ...r, proyecto_id: p.id }).select('id')); if (!x) no(409, 'Ese presupuesto ya se ha enviado. Haz uno nuevo.'); return { id: x.id };
    },
    async presupuesto_borrar() { soloAdmin(); await leer(db.from('presupuestos').delete().eq('id', id(b.id)).eq('estado', 'borrador').select('id')); return { ok: true }; },
    async presupuesto_enviar() {
      soloAdmin(); const q = await uno('presupuestos', b.id, 'ese presupuesto'); if (q.estado !== 'borrador') no(409, 'Ese presupuesto ya se ha enviado.'); if (!q.lineas.length || !(Number(q.total) > 0)) no(400, 'Añade al menos una línea con precio.'); const p = await proyecto(q.proyecto_id); const cliente = await clienteDe(p);
      const citas = await leer(db.from('servicios_jardin').select('id').eq('proyecto_id', p.id).eq('tipo', 'visita')); const visita = (await visitasLibres(p.customer_id)).find((v) => citas.some((s) => s.id === v.id)); const t = totales(q.lineas, visita?.importe || 0); const vence = sumarDias(hoy, q.dias);
      const documento = { numero: numeroPresupuesto(q), proyecto: numeroProyecto(p), nombre: p.nombre, cliente: cliente.nombre, direccion: `${p.sitio.direccion}, ${p.sitio.cp} ${p.sitio.pueblo}`, lineas: q.lineas.map(paraCliente), ...t, nota: q.nota || '', dia: hoy, vence, condiciones: PRESUPUESTO_VERSION };
      await leer(db.from('presupuestos').update({ estado: 'anulado' }).eq('proyecto_id', p.id).eq('estado', 'enviado').select('id'));
      const { data, error } = await db.from('presupuestos').update({ estado: 'enviado', documento, huella: createHash('sha256').update(JSON.stringify(documento)).digest('hex'), base: t.base, iva: t.iva, total: t.total, visita_id: visita?.id || null, descuento: t.descuento, vence, enviado_el: ahora.toISOString() }).eq('id', q.id).eq('estado', 'borrador').select('id'); if (error?.code === '23505' || (!error && !data.length)) no(409, 'Ese presupuesto ya se ha enviado.'); if (error) throw new Error(error.message);
      if (['valorando', 'presupuestado', 'perdido'].includes(p.estado)) await leer(db.from('proyectos').update({ estado: 'presupuestado', cerrado_el: null }).eq('id', p.id).select('id'));
      const aviso = await avisar(p, 'Tu presupuesto está listo', `${p.nombre}: ${euros(t.pagar)}, con IVA. Míralo y dinos si lo hacemos.`); const correo = await escribir(cliente.email, correoPresupuesto(documento, cliente)); return { ok: true, aviso: aviso > 0, correo };
    },
    /** La única acción del cliente que cambia algo aquí. */
    async presupuesto_decidir() {
      const q = await uno('presupuestos', b.id, 'ese presupuesto'); const p = await proyecto(q.proyecto_id); if (p.customer_id !== yo.id || q.estado === 'borrador') no(404, 'No encontramos ese presupuesto.'); if (q.estado !== 'enviado') no(409, 'Este presupuesto ya no está pendiente.'); if (caducado(q, hoy)) no(409, 'Este presupuesto ha caducado. Escríbenos y te mandamos otro.');
      const acepta = b.decision === 'acepta'; if (!acepta && b.decision !== 'no') no(400, 'Elige una opción.'); const nombre = texto(b.nombre, 80); if (acepta && (b.condiciones !== true || nombre.length < 2)) no(400, 'Escribe tu nombre y acepta las condiciones.');
      if (acepta && q.visita_id && !(await visitasLibres(p.customer_id)).some((v) => v.id === q.visita_id)) no(409, 'La visita ya se ha descontado en otro trabajo. Te mandamos el presupuesto corregido.');
      const { data, error } = await db.from('presupuestos').update({ estado: acepta ? 'aceptado' : 'rechazado', decidido_el: ahora.toISOString(), decidido_por: nombre || null, motivo: texto(b.motivo, 500) || null }).eq('id', q.id).eq('estado', 'enviado').select('id'); if (error?.code === '23505') no(409, 'La visita ya se ha descontado en otro trabajo. Te mandamos el presupuesto corregido.'); if (error) throw new Error(error.message); if (!data.length) no(409, 'Este presupuesto ya no está pendiente.');
      await leer(db.from('proyectos').update(acepta ? { estado: 'aceptado' } : { estado: 'perdido', cerrado_el: ahora.toISOString() }).eq('id', p.id).select('id')); await avisarEquipo(db, acepta ? 'Presupuesto aceptado' : 'Presupuesto no aceptado', `${numeroProyecto(p)}, ${p.nombre}: ${euros(q.total)}.`, enviar); return { ok: true };
    },
    // ─── Días de trabajo de un presupuesto aceptado ───
    async programar() {
      soloAdmin(); const p = await proyecto(); const [q] = await leer(db.from('presupuestos').select('id, numero').eq('proyecto_id', p.id).eq('estado', 'aceptado').order('decidido_el', { ascending: false }).limit(1)); if (!q) no(409, 'El cliente todavía no ha aceptado un presupuesto.');
      const minutos = Math.round(numero(b.minutos, 60, 480, 'las horas') / 30) * 30; const [cita] = await leer(db.from('servicios_jardin').select('viaje, zona').eq('proyecto_id', p.id).limit(1)); if (!cita) no(409, 'Este proyecto no tiene ninguna cita de la que sacar el viaje.'); const c = { minutos, viaje: cita.viaje, zona: cita.zona }; const { dias, quien } = await libres(c);
      if (!b.inicio) return { dias }; const inicio = new Date(b.inicio).toISOString();
      for (const jardinero_id of quien(inicio)) { const { data, error } = await db.from('servicios_jardin').insert({ ...sitio(inicio, c), jardinero_id, customer_id: p.customer_id, jardin_id: p.jardin_id, proyecto_id: p.id, presupuesto_id: q.id, tipo: 'servicio', estado: 'aceptado', aceptado_el: ahora.toISOString(), zona: c.zona, jardin: p.sitio, minutos, precio: 0, condiciones: PRESUPUESTO_VERSION }).select(columnas); if (!error) { await leer(db.from('proyectos').update({ estado: 'en_curso' }).eq('id', p.id).eq('estado', 'aceptado').select('id')); await avisar(p, 'Ya tenemos día para tu jardín', `Vamos el ${cuando(inicio)}.`); return { id: data[0].id }; } if (error.code !== '23P01') throw new Error(error.message); }
      return no(409, 'Ese hueco se acaba de ocupar. Elige otro.');
    },
    // ─── Facturas: se emiten en el programa de gestión; aquí llega el PDF ───
    async factura_pedir() { soloAdmin(); const p = await proyecto(); const ruta = `${p.customer_id}/${p.id}/${randomUUID()}.pdf`; const { data, error } = await db.storage.from(CUBO).createSignedUploadUrl(ruta); if (error) throw new Error(error.message); return { ruta, permiso: data.token }; },
    async factura_poner() {
      soloAdmin(); const p = await proyecto(); const ruta = texto(b.ruta, 160); if (!ruta.startsWith(`${p.customer_id}/${p.id}/`) || !(await existe(ruta))) no(409, 'El PDF no ha llegado. Súbelo otra vez.'); const fecha = texto(b.fecha, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) no(400, 'Revisa la fecha.');
      const r = { proyecto_id: p.id, numero: texto(b.numero, 30), fecha, base: numero(b.base, 0.01, 1e6, 'la base'), total: numero(b.total, 0.01, 1e6, 'el total'), ruta }; if (!r.numero) no(400, 'Falta el número de factura.'); if (r.total < r.base) no(400, 'El total no puede ser menor que la base.');
      const { error } = await db.from('proyecto_facturas').insert(r).select('id'); if (error?.code === '23505') no(409, 'Esa factura ya está subida.'); if (error) throw new Error(error.message);
      const cliente = await clienteDe(p); const aviso = await avisar(p, 'Tienes una factura nueva', `${r.numero}, ${euros(r.total)}.`); const { data: pdf } = await db.storage.from(CUBO).download(ruta); const correo = await escribir(cliente.email, correoFactura(r, p, cliente), null, pdf && { nombre: `factura-${r.numero.replace(/[^\w-]/g, '-')}.pdf`, contenido: Buffer.from(await pdf.arrayBuffer()).toString('base64') }); return { ok: true, aviso: aviso > 0, correo };
    },
    async factura_pagada() { soloAdmin(); await leer(db.from('proyecto_facturas').update({ pagada_el: b.pagada === false ? null : hoy }).eq('id', id(b.id)).select('id')); return { ok: true }; },
    async factura_ver() { const f = await uno('proyecto_facturas', b.id, 'esa factura'); const p = await proyecto(f.proyecto_id); if (!yo.es_admin && p.customer_id !== yo.id) no(404, 'No encontramos esa factura.'); const { data, error } = await db.storage.from(CUBO).createSignedUrl(f.ruta, 300); if (error) throw new Error(error.message); return { url: data.signedUrl }; },
    // ─── Horas y material ───
    async coste_poner() {
      soloAdmin(); const p = await proyecto(); if (!['horas', 'material', 'otro'].includes(b.tipo)) no(400, 'Elige qué es.'); const r = { tipo: b.tipo, texto: texto(b.texto, 160), cantidad: numero(b.cantidad, 0.01, 1e5, 'la cantidad'), coste: b.coste === null || b.coste === '' || b.coste === undefined ? null : numero(b.coste, 0, 1e5, 'el coste') }; if (!r.texto) no(400, 'Falta la descripción.');
      const [x] = b.id ? await leer(db.from('proyecto_costes').update(r).eq('id', id(b.id)).eq('proyecto_id', p.id).select('id')) : await leer(db.from('proyecto_costes').insert({ ...r, proyecto_id: p.id, dia: hoy, apuntado_por: yo.id }).select('id')); if (!x) no(404, 'No encontramos esa línea.'); return { id: x.id };
    },
    async coste_quitar() { soloAdmin(); await leer(db.from('proyecto_costes').delete().eq('id', id(b.id)).select('id')); return { ok: true }; },
    /** El jardinero dice qué ha gastado, sin ver costes: los pone la oficina. */
    async material() {
      const s = await delEquipo(); if (!s.proyecto_id || !['en_casa', 'en_marcha', 'terminado'].includes(s.estado)) no(409, 'Ahora no se puede apuntar material.');
      if (b.quitar) await leer(db.from('proyecto_costes').delete().eq('id', id(b.quitar)).eq('servicio_id', s.id).eq('tipo', 'material').is('coste', null).select('id')); else if (b.texto !== undefined) { const t = texto(b.texto, 160); if (!t) no(400, 'Escribe qué has gastado.'); await leer(db.from('proyecto_costes').insert({ proyecto_id: s.proyecto_id, servicio_id: s.id, tipo: 'material', texto: t, cantidad: numero(b.cantidad, 0.01, 1e4, 'la cantidad'), dia: hoy, apuntado_por: yo.id }).select('id')); }
      return { material: await leer(db.from('proyecto_costes').select('id, texto, cantidad').eq('servicio_id', s.id).eq('tipo', 'material').order('creado_el')) };
    },
  };
}
