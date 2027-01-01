// Servicio de jardinería. Todo pasa por aquí: el cliente ve y cambia lo suyo; el equipo, la agenda; cada jardinero, sus citas.
import { createClient } from '@supabase/supabase-js';
import { ALTURAS, CAMBIOS, CESPED, CONDICIONES_VERSION, ESTADOS_JARDIN, TAREAS, VISITA_MIN, abierto, calcularTiempo, desviacion, enMadrid, finDe, huecos, instante, pideInicio, precioDe, puedeCambiar, sumarDias, zonaDe } from '../src/lib/jardineria.js';
import { avisarCliente, avisarEquipo, correo, correoCita, correoParte, cuando, documentoDe, huellaDe } from './_lib/jardineria.js';
import { leer, mandar } from './_lib/push.js';

export const config = { maxDuration: 30 };
const conectar = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
class Aviso extends Error { constructor(codigo, texto) { super(texto); this.codigo = codigo; } }
const no = (codigo, texto) => { throw new Aviso(codigo, texto); };
const MAX_ABIERTOS = 3;
const COLUMNAS = 'id, numero, customer_id, jardinero_id, tipo, estado, inicio, fin, viaje, zona, jardin, minutos, calculado, precio, nota, condiciones, pedido_el, aceptado_el, camino_el, empezado_el, terminado_el, firmado_el, motivo, hecho, resumen, importe, email_el';
const texto = (v, max) => String(v ?? '').trim().slice(0, max);

function leerJardin(j = {}) {
  const r = { cp: texto(j.cp, 5), pueblo: texto(j.pueblo, 80), direccion: texto(j.direccion, 160), indicaciones: texto(j.indicaciones, 300), telefono: texto(j.telefono, 18), m2: Math.round(Number(j.m2)), cesped: texto(j.cesped, 20), seto: Math.round(Number(j.seto) || 0), altura: texto(j.altura, 20) || 'bajo', estado: texto(j.estado, 20) };
  if (!(r.m2 >= 1 && r.m2 <= 20000)) no(400, 'Dinos cuánto mide el jardín, en metros cuadrados.');
  if (!Object.hasOwn(CESPED, r.cesped) || !Object.hasOwn(ESTADOS_JARDIN, r.estado) || !Object.hasOwn(ALTURAS, r.altura) || !(r.seto >= 0 && r.seto <= 1000)) no(400, 'Falta algún dato del jardín.');
  return r;
}
/** Duración, zona y precio. Siempre se calculan aquí: lo que mande la app no cuenta. */
function calcular(tipo, j, a) {
  if (!['visita', 'servicio'].includes(tipo)) no(400, 'Elige una visita o un servicio.');
  const z = zonaDe(j.cp, j.pueblo); if (!z) no(400, 'Todavía no llegamos hasta ahí: vamos a 30 km de la tienda como mucho.');
  if (tipo === 'visita') return { ...z, minutos: VISITA_MIN, calculado: null, precio: precioDe('visita', VISITA_MIN, z.zona, a) };
  const t = calcularTiempo(j, Number(a.factor)); if (t.visita) no(409, `${t.visita} Pide primero una visita.`);
  return { ...z, minutos: t.minutos, calculado: t.calculado, precio: precioDe('servicio', t.minutos, z.zona, a) };
}

export function crearServicios({ db: abrir = conectar, enviar = mandar, escribir = correo, ahora: reloj = () => new Date() } = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) { console.error('[servicios] falta configuración'); return res.status(500).json({ error: 'No disponible' }); }
    const db = abrir(); const ahora = reloj(); const b = req.body || {};
    try {
      const token = /^Bearer (.+)$/.exec(req.headers?.authorization || '')?.[1]; const { data: sesion } = token ? await db.auth.getUser(token) : {};
      if (!sesion?.user) no(401, 'Entra con tu cuenta.');
      const [yo] = await leer(db.from('customers').select('id, nombre, email, numero_socio, es_admin').eq('auth_id', sesion.user.id).order('created_at').limit(1)); if (!yo) no(401, 'Entra con tu cuenta.');
      const [a] = await leer(db.from('jardineria_ajustes').select('*')); const jardineros = await leer(db.from('jardineros').select('id, nombre, customer_id, activo'));
      const soy = jardineros.find((j) => j.activo && j.customer_id === yo.id); const equipo = yo.es_admin === true || Boolean(soy);
      if (!a || (!a.abierto && !equipo)) { if (b.accion === 'ver') return res.status(200).json({ abierto: false }); no(403, 'Este servicio todavía no está abierto.'); }

      const uno = async () => { const [s] = await leer(db.from('servicios_jardin').select(COLUMNAS).eq('id', texto(b.id, 40)).limit(1)); return s; };
      const mio = async () => { const s = await uno(); if (!s || s.customer_id !== yo.id) no(404, 'No encontramos ese servicio.'); return s; };
      const delEquipo = async () => { if (!equipo) no(403, 'Solo para el equipo.'); const s = await uno(); if (!s || !(yo.es_admin || s.jardinero_id === soy.id)) no(404, 'No encontramos ese servicio.'); return s; };
      const soloAdmin = () => { if (!yo.es_admin) no(403, 'Solo para administradores.'); };
      /** Cambia de estado solo si sigue en el que estaba: dos toques a la vez no hacen el paso dos veces. */
      const pasar = async (s, paso, cambios = {}) => {
        const [desde, a_] = CAMBIOS[paso]; if (!desde.includes(s.estado)) no(409, 'Este servicio ya ha cambiado. Actualiza la pantalla.');
        const [r] = await leer(db.from('servicios_jardin').update({ estado: a_, ...cambios }).eq('id', s.id).eq('estado', s.estado).select(COLUMNAS)); if (!r) no(409, 'Este servicio ya ha cambiado. Actualiza la pantalla.'); return r;
      };
      const libres = async (c, menos) => {
        const hasta = sumarDias(enMadrid(ahora).dia, a.dias_vista + 2);
        const [ocupados, cerrados] = await Promise.all([leer(db.from('servicios_jardin').select('id, jardinero_id, desde, hasta').not('estado', 'in', '(rechazado,cancelado)').gte('hasta', ahora.toISOString()).lte('desde', `${hasta}T00:00:00Z`)), leer(db.from('jardineria_cerrados').select('dia').gte('dia', enMadrid(ahora).dia))]);
        const activos = jardineros.filter((j) => j.activo).map((j) => j.id); const ocupa = ocupados.filter((o) => o.id !== menos).map((o) => ({ jardinero: o.jardinero_id, desde: o.desde, hasta: o.hasta }));
        const d = { ...c, ajustes: a, cerrados: cerrados.map((x) => x.dia), ocupados: ocupa, ahora };
        return { dias: huecos({ ...d, jardineros: activos }), quien: (inicio) => activos.filter((j) => huecos({ ...d, jardineros: [j] }).some((x) => x.horas.some((h) => h.inicio === inicio))) };
      };
      const sitio = (inicio, c) => { const m = enMadrid(inicio); const fin = instante(m.dia, finDe(m.min, c.minutos, a)); return { inicio, fin: fin.toISOString(), viaje: c.viaje, desde: new Date(+new Date(inicio) - c.viaje * 60000).toISOString(), hasta: new Date(+fin + c.viaje * 60000).toISOString() }; };
      /** Lo guarda con el primer jardinero libre. Si otro cliente se adelanta, la base de datos lo impide y se prueba con el siguiente. */
      const reservar = async (inicio, c, menos, guardar) => {
        const { quien } = await libres(c, menos); const ocupado = 'Ese hueco se acaba de ocupar. Elige otro, por favor.'; const lista = quien(inicio); if (!lista.length) no(409, ocupado);
        for (const jardinero_id of lista) { const { data, error } = await guardar({ ...sitio(inicio, c), jardinero_id }); if (!error) { if (!data?.length) no(409, 'Este servicio ya ha cambiado. Actualiza la pantalla.'); return data[0]; } if (error.code !== '23P01') throw new Error(error.message); }
        return no(409, ocupado);
      };
      const inicioDe = () => { const t = Date.parse(b.inicio); if (!Number.isFinite(t)) no(400, 'Elige día y hora.'); return new Date(t).toISOString(); };

      const acciones = {
        // ─── Cliente ───
        async ver() {
          const [jardines, servicios] = await Promise.all([leer(db.from('jardines').select('id, cp, pueblo, direccion, indicaciones, telefono, m2, cesped, seto, altura, estado').eq('customer_id', yo.id).order('actualizado_el', { ascending: false }).limit(10)), leer(db.from('servicios_jardin').select(COLUMNAS).eq('customer_id', yo.id).order('inicio', { ascending: false }).limit(200))]);
          const { hora, salida_cerca, salida_lejos, visita_cerca, visita_lejos, factor } = a;
          return { abierto: true, equipo, tarifa: { hora, salida_cerca, salida_lejos, visita_cerca, visita_lejos, factor: Number(factor) }, jardines, servicios: servicios.map(({ jardinero_id, calculado, customer_id, ...s }) => s) };
        },
        async huecos() {
          if (b.id) { const s = equipo ? await uno() : await mio(); if (!s) no(404, 'No encontramos ese servicio.'); return { dias: (await libres({ minutos: s.minutos, viaje: s.viaje, zona: s.zona }, s.id)).dias }; }
          const c = calcular(b.tipo, leerJardin(b.jardin), a); return { minutos: c.minutos, precio: c.precio, zona: c.zona, dias: (await libres(c)).dias };
        },
        async pedir() {
          const j = leerJardin(b.jardin); if (j.direccion.length < 4) no(400, 'Falta la dirección.'); if (!/^[+0-9 ]{9,18}$/.test(j.telefono)) no(400, 'Falta un teléfono para avisarte al llegar.');
          const c = calcular(b.tipo, j, a); const inicio = inicioDe();
          if (Number(b.precio) !== c.precio) no(409, 'El precio ha cambiado. Revísalo antes de confirmar.'); if (b.condiciones !== true) no(400, 'Falta aceptar las condiciones.');
          const pronto = pideInicio(inicio, +ahora); if (pronto && b.inicioExpreso !== true) no(400, 'Para ir antes de 14 días necesitamos que nos lo pidas marcando la casilla. Si no, elige una fecha más adelante.');
          const abiertos = (await leer(db.from('servicios_jardin').select('id, estado').eq('customer_id', yo.id).not('estado', 'in', '(firmado,rechazado,cancelado)'))).filter(abierto); if (abiertos.length >= MAX_ABIERTOS) no(409, 'Ya tienes tres citas abiertas. Cuando termine una, puedes pedir otra.');
          const [guardado] = await leer(db.from('jardines').upsert({ ...j, indicaciones: j.indicaciones || null, customer_id: yo.id, actualizado_el: ahora.toISOString() }, { onConflict: 'customer_id,cp,pueblo,direccion' }).select('id'));
          const s = await reservar(inicio, c, null, (x) => db.from('servicios_jardin').insert({ ...x, customer_id: yo.id, jardin_id: guardado.id, tipo: b.tipo, zona: c.zona, jardin: { ...j, km: c.km }, minutos: c.minutos, calculado: c.calculado, precio: c.precio, nota: texto(b.nota, 500) || null, condiciones: CONDICIONES_VERSION, inicio_expreso: pronto }).select(COLUMNAS));
          await avisarEquipo(db, b.tipo === 'visita' ? 'Nueva visita pedida' : 'Nuevo servicio pedido', `${j.pueblo}, ${j.m2} m². ${cuando(s.inicio)}.`, enviar);
          return { id: s.id };
        },
        async mover() {
          const s = equipo && b.equipo === true ? await delEquipo() : await mio(); const admin = b.equipo === true; if (!admin && !puedeCambiar(s, +ahora)) no(409, 'Faltan menos de 24 horas: llámanos y lo vemos.');
          if (!CAMBIOS.mover[0].includes(s.estado)) no(409, 'Este servicio ya no se puede mover.');
          const inicio = inicioDe(); const pronto = !admin && pideInicio(inicio, +ahora); if (pronto && b.inicioExpreso !== true) no(400, 'Para ir antes de 14 días necesitamos que nos lo pidas marcando la casilla.');
          const r = await reservar(inicio, { minutos: s.minutos, viaje: s.viaje, zona: s.zona }, s.id, (x) => db.from('servicios_jardin').update({ ...x, ...(pronto && { inicio_expreso: true }), estado: admin ? 'aceptado' : 'solicitado', aceptado_el: admin ? ahora.toISOString() : null }).eq('id', s.id).eq('estado', s.estado).select(COLUMNAS));
          if (admin) await avisarCliente(db, r, 'movido', enviar); else await avisarEquipo(db, 'Un cliente ha cambiado la hora', `${r.jardin.pueblo}: ${cuando(r.inicio)}. Hay que aceptarla.`, enviar);
          return { ok: true };
        },
        async cancelar() {
          const admin = b.equipo === true; const s = admin ? await delEquipo() : await mio(); if (!admin && !puedeCambiar(s, +ahora)) no(409, 'Faltan menos de 24 horas: llámanos y lo vemos.');
          const r = await pasar(s, 'cancelar', { motivo: texto(b.motivo, 300) || null, cerrado_el: ahora.toISOString() });
          if (admin) await avisarCliente(db, r, 'cancelado', enviar); else await avisarEquipo(db, 'Cita cancelada', `${r.jardin.pueblo}, ${cuando(r.inicio)}.`, enviar); return { ok: true };
        },
        async firmar() {
          const admin = b.equipo === true; const s = admin ? await delEquipo() : await mio(); const firma = String(b.firma || ''); const nombre = texto(b.nombre, 80);
          if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(firma) || firma.length < 400 || firma.length > 200000) no(400, 'No hemos recibido la firma. Inténtalo otra vez.'); if (nombre.length < 2) no(400, 'Escribe el nombre de quien firma.');
          if (s.estado !== 'terminado') no(409, 'Este parte ya no está pendiente de firma.');
          const [cliente] = admin ? await leer(db.from('customers').select('id, nombre, email, numero_socio').eq('id', s.customer_id)) : [yo];
          const documento = documentoDe(s, cliente, { nombre, donde: admin ? 'móvil del jardinero' : 'móvil del cliente' }, ahora); const huella = huellaDe(documento, firma);
          const r = await pasar(s, 'firmar', { firma, documento, huella, firmado_el: ahora.toISOString(), cerrado_el: ahora.toISOString() });
          const sale = await escribir(cliente.email, correoParte(documento, huella), firma); if (sale) await db.from('servicios_jardin').update({ email_el: ahora.toISOString() }).eq('id', r.id);
          if (!admin) await avisarEquipo(db, 'Parte firmado', `${documento.parte}, ${r.jardin.pueblo}.`, enviar); return { ok: true, correo: sale };
        },
        async parte() {
          const s = b.equipo === true ? await delEquipo() : await mio(); const [x] = await leer(db.from('servicios_jardin').select('documento, huella, firma').eq('id', s.id)); if (!x.documento) no(404, 'Todavía no hay parte firmado.'); return x;
        },
        // ─── Equipo ───
        async agenda() {
          if (!equipo) no(403, 'Solo para el equipo.'); const hoy = enMadrid(ahora).dia;
          let q = db.from('servicios_jardin').select(`${COLUMNAS}, cliente:customers(nombre, numero_socio)`).not('estado', 'in', '(rechazado,cancelado)').gte('inicio', `${sumarDias(hoy, -14)}T00:00:00Z`).order('inicio').limit(300); if (!yo.es_admin) q = q.eq('jardinero_id', soy.id);
          const [citas, cerrados, hechos] = await Promise.all([leer(q), leer(db.from('jardineria_cerrados').select('dia, motivo').gte('dia', hoy).order('dia')), yo.es_admin ? leer(db.from('servicios_jardin').select('calculado, empezado_el, terminado_el').eq('estado', 'firmado').eq('tipo', 'servicio').order('inicio', { ascending: false }).limit(50)) : []]);
          return { hoy, admin: yo.es_admin === true, abierto: a.abierto, citas, cerrados, jardineros: jardineros.map(({ id, nombre }) => ({ id, nombre })), factor: Number(a.factor), desviacion: desviacion(hechos.map((h) => ({ calculado: h.calculado, reales: (new Date(h.terminado_el) - new Date(h.empezado_el)) / 60000 }))) };
        },
        async aceptar() { soloAdmin(); const r = await pasar(await delEquipo(), 'aceptar', { aceptado_el: ahora.toISOString() }); const [c] = await leer(db.from('customers').select('nombre, email').eq('id', r.customer_id)); await avisarCliente(db, r, 'aceptado', enviar); await escribir(c.email, correoCita(r, c)); return { ok: true }; },
        async rechazar() { soloAdmin(); const r = await pasar(await delEquipo(), 'rechazar', { motivo: texto(b.motivo, 300) || null, cerrado_el: ahora.toISOString() }); await avisarCliente(db, r, 'rechazado', enviar); return { ok: true }; },
        async camino() { const r = await pasar(await delEquipo(), 'camino', { camino_el: ahora.toISOString() }); await avisarCliente(db, r, 'de_camino', enviar); return { ok: true }; },
        async empezar() { await pasar(await delEquipo(), 'empezar', { empezado_el: ahora.toISOString() }); return { ok: true }; },
        async terminar() {
          const s = await delEquipo(); const hecho = [...new Set(Array.isArray(b.hecho) ? b.hecho : [])].filter((x) => TAREAS.includes(x)); if (!hecho.length) no(400, 'Marca lo que se ha hecho.');
          const importe = b.importe === undefined ? Number(s.precio) : Number(b.importe); if (!(importe >= 0 && importe <= Number(s.precio))) no(400, 'El importe no puede pasar del precio que aceptó el cliente.');
          const r = await pasar(s, 'terminar', { terminado_el: ahora.toISOString(), hecho, resumen: texto(b.resumen, 1000) || null, importe }); await avisarCliente(db, r, 'terminado', enviar); return { ok: true };
        },
        async cerrar_dia() { soloAdmin(); const dia = texto(b.dia, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(Date.parse(dia))) no(400, 'Elige un día.'); await leer(db.from('jardineria_cerrados').upsert({ dia, motivo: texto(b.motivo, 80) || null }, { onConflict: 'dia' }).select('dia')); return { ok: true }; },
        async abrir_dia() { soloAdmin(); await leer(db.from('jardineria_cerrados').delete().eq('dia', texto(b.dia, 10)).select('dia')); return { ok: true }; },
        async ajustar() { soloAdmin(); const f = Number(b.factor); if (!(f >= 0.5 && f <= 2)) no(400, 'Ajuste fuera de rango.'); await leer(db.from('jardineria_ajustes').update({ factor: f }).eq('id', true).select('id')); return { ok: true }; },
      };
      if (!Object.hasOwn(acciones, b.accion)) no(400, 'No sé qué hacer con eso.');
      return res.status(200).json(await acciones[b.accion]());
    } catch (e) {
      if (e instanceof Aviso) return res.status(e.codigo).json({ error: e.message });
      console.error('[servicios]', b.accion, e.message); return res.status(502).json({ error: 'Ahora mismo no se puede. Prueba en unos minutos.' });
    }
  };
}
export default crearServicios();
