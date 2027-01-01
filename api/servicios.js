// Servicio de jardinería. Todo pasa por aquí: el cliente ve y cambia lo suyo; el equipo, la agenda; cada jardinero, sus citas.
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { ALTURAS, CAMBIOS, CAUSAS, CESPED, CONDICIONES_VERSION, DIAS_DESCUENTO, DIFERENCIAS, ESPERA_MIN, ESTADOS_JARDIN, FALTAS, FASES, MAX_FOTOS, TAREAS, VISITA_MIN, abierto, calcularTiempo, cobroDe, descuentoDe, desviacion, dineroPendiente, enMadrid, esperaCumplida, finDe, huecos, instante, pendienteDeCambio, pideInicio, precioDe, puedeCambiar, puedeCancelar, puedeReclamar, llegamosTarde, reservaDe, sumarDias, zonaDe } from '../src/lib/jardineria.js';
import { avisarCliente, avisarEquipo, avisarJardinero, correo, correoCita, correoParte, cuando, documentoDe, huellaDe } from './_lib/jardineria.js';
import { leer, mandar } from './_lib/push.js';
import { accionesProyectos, apuntarHoras, deCliente, proyectoDe } from './_lib/proyectos.js';

export const config = { maxDuration: 30 };
const conectar = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
class Aviso extends Error { constructor(codigo, texto) { super(texto); this.codigo = codigo; } }
const no = (codigo, texto) => { throw new Aviso(codigo, texto); };
const MAX_ABIERTOS = 3;
const COLUMNAS = 'id, numero, customer_id, jardinero_id, tipo, estado, inicio, fin, viaje, zona, jardin, minutos, calculado, precio, nota, condiciones, pedido_el, aceptado_el, camino_el, llegado_el, empezado_el, terminado_el, firmado_el, motivo, cambio, precio_pedido, sin_fotos, hecho, resumen, importe, email_el, cerrado_el, reserva, reserva_estado, retenido, causa, reclamacion, descuento, jardin_id, proyecto_id, presupuesto_id';
const CUBO = 'servicios';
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
  const z = zonaDe(j.cp, j.pueblo); if (!z) no(400, 'Todavía no llegamos hasta ahí: trabajamos en Pamplona y alrededores.');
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
      const [a] = await leer(db.from('jardineria_ajustes').select('*')); const jardineros = await leer(db.from('jardineros').select('id, nombre, email, customer_id, activo, dias, abre, cierra, coste_hora').order('nombre'));
      const soy = jardineros.find((j) => j.activo && j.customer_id === yo.id); const equipo = yo.es_admin === true || Boolean(soy);
      // Cerrado significa que no se piden citas nuevas: quien ya tiene alguna la sigue, la firma y ve sus presupuestos y facturas.
      if (!a) no(403, 'Este servicio todavía no está abierto.');
      if (!a.abierto && !equipo && (b.accion === 'pedir' || (b.accion === 'huecos' && !b.id) || !(await leer(db.from('servicios_jardin').select('id').eq('customer_id', yo.id).limit(1)))?.length)) { if (b.accion === 'ver') return res.status(200).json({ abierto: false }); no(403, 'Este servicio todavía no está abierto.'); }

      const uno = async () => { const [s] = await leer(db.from('servicios_jardin').select(COLUMNAS).eq('id', texto(b.id, 40)).limit(1)); return s; };
      const mio = async () => { const s = await uno(); if (!s || s.customer_id !== yo.id) no(404, 'No encontramos ese servicio.'); return s; };
      const delEquipo = async () => { if (!equipo) no(403, 'Solo para el equipo.'); const s = await uno(); if (!s || !(yo.es_admin || s.jardinero_id === soy?.id)) no(404, 'No encontramos ese servicio.'); return s; };
      const soloAdmin = () => { if (!yo.es_admin) no(403, 'Solo para administradores.'); };
      /** Cambia de estado solo si sigue en el que estaba: dos toques a la vez no hacen el paso dos veces. */
      const pasar = async (s, paso, cambios = {}) => {
        const [desde, a_] = CAMBIOS[paso]; if (!desde.includes(s.estado)) no(409, 'Este servicio ya ha cambiado. Actualiza la pantalla.');
        const [r] = await leer(db.from('servicios_jardin').update({ estado: a_, ...cambios }).eq('id', s.id).eq('estado', s.estado).select(COLUMNAS)); if (!r) no(409, 'Este servicio ya ha cambiado. Actualiza la pantalla.'); return r;
      };
      const libres = async (c, menos, aj = a) => {
        const hasta = sumarDias(enMadrid(ahora).dia, a.dias_vista + 2);
        const [ocupados, cerrados, fuera] = await Promise.all([leer(db.from('servicios_jardin').select('id, jardinero_id, desde, hasta').not('estado', 'in', '(rechazado,cancelado)').gte('hasta', ahora.toISOString()).lte('desde', `${hasta}T00:00:00Z`)), leer(db.from('jardineria_cerrados').select('dia').gte('dia', enMadrid(ahora).dia)), leer(db.from('jardineros_ausencias').select('jardinero_id, desde, hasta').gte('hasta', enMadrid(ahora).dia))]);
        const activos = jardineros.filter((j) => j.activo).map((j) => ({ ...j, ausencias: fuera.filter((x) => x.jardinero_id === j.id) })); const ocupa = ocupados.filter((o) => o.id !== menos).map((o) => ({ jardinero: o.jardinero_id, desde: o.desde, hasta: o.hasta }));
        const d = { ...c, ajustes: aj, cerrados: cerrados.map((x) => x.dia), ocupados: ocupa, ahora };
        return { dias: huecos({ ...d, jardineros: activos }), quien: (inicio) => activos.filter((j) => huecos({ ...d, jardineros: [j] }).some((x) => x.horas.some((h) => h.inicio === inicio))).map((j) => j.id) };
      };
      const sitio = (inicio, c) => { const m = enMadrid(inicio); const fin = instante(m.dia, finDe(m.min, c.minutos, a)); return { inicio, fin: fin.toISOString(), viaje: c.viaje, desde: new Date(+new Date(inicio) - c.viaje * 60000).toISOString(), hasta: new Date(+fin + c.viaje * 60000).toISOString() }; };
      /** Lo guarda con el primer jardinero libre. Si otro cliente se adelanta, la base de datos lo impide y se prueba con el siguiente. */
      const reservar = async (inicio, c, menos, guardar) => {
        const { quien } = await libres(c, menos); const ocupado = 'Ese hueco se acaba de ocupar. Elige otro, por favor.'; const lista = quien(inicio); if (!lista.length) no(409, ocupado);
        for (const jardinero_id of lista) { const { data, error } = await guardar({ ...sitio(inicio, c), jardinero_id }); if (!error) { if (!data?.length) no(409, 'Este servicio ya ha cambiado. Actualiza la pantalla.'); return data[0]; } if (error.code !== '23P01') throw new Error(error.message); }
        return no(409, ocupado);
      };
      /** Sus visitas firmadas y pagadas que aún no se han descontado de ningún trabajo. */
      const sinDescontar = async (cliente = yo.id) => {
        const v = await leer(db.from('servicios_jardin').select('id, jardin, importe, firmado_el').eq('customer_id', cliente).eq('tipo', 'visita').eq('estado', 'firmado').eq('reserva_estado', 'pagada').gte('firmado_el', new Date(+ahora - DIAS_DESCUENTO * 86400000).toISOString()).order('firmado_el', { ascending: false })); if (!v.length) return v;
        const ids = v.map((x) => x.id); const ya = (await Promise.all([leer(db.from('servicios_jardin').select('visita_id').in('visita_id', ids).not('estado', 'in', '(rechazado,cancelado)')), leer(db.from('presupuestos').select('visita_id').in('visita_id', ids).eq('estado', 'aceptado'))])).flat(); return v.filter((x) => !ya.some((y) => y.visita_id === x.id));
      };
      const conDescuento = async (tipo, j, c) => { const d = tipo === 'servicio' ? descuentoDe(tipo, j, await sinDescontar(), +ahora) : null; const descuento = Math.min(d?.importe || 0, c.precio); return { ...c, descuento, visita_id: d?.id || null, precio: c.precio - descuento }; };
      const jardineroDe = (s) => jardineros.find((j) => j.id === s.jardinero_id);
      const fotosDe = (s) => leer(db.from('servicio_fotos').select('id, fase, ruta').eq('servicio_id', s.id).eq('lista', true).order('created_at'));
      const exigirFoto = async (s, fase) => { const motivo = texto(b.sinFotos, 200); if (motivo.length >= 5) return motivo; if (!(await fotosDe(s)).some((f) => f.fase === fase)) no(409, fase === 'antes' ? 'Haz al menos una foto de cómo está el jardín.' : 'Haz al menos una foto de cómo ha quedado.'); return null; };
      /** La decisión del cliente sobre el cambio: en su móvil, o en el del jardinero con su firma. */
      const firmaDe = () => { const firma = String(b.firma || ''); const nombre = texto(b.nombre, 80); if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(firma) || firma.length < 400 || firma.length > 200000) no(400, 'No hemos recibido la firma. Inténtalo otra vez.'); if (nombre.length < 2) no(400, 'Escribe el nombre de quien firma.'); return { firma, nombre }; };
      const inicioDe = () => { const t = Date.parse(b.inicio); if (!Number.isFinite(t)) no(400, 'Elige día y hora.'); return new Date(t).toISOString(); };

      const acciones = {
        // ─── Cliente ───
        async ver() {
          const [jardines, servicios] = await Promise.all([leer(db.from('jardines').select('id, cp, pueblo, direccion, indicaciones, telefono, m2, cesped, seto, altura, estado').eq('customer_id', yo.id).order('actualizado_el', { ascending: false }).limit(10)), leer(db.from('servicios_jardin').select(COLUMNAS).eq('customer_id', yo.id).order('inicio', { ascending: false }).limit(200))]);
          const { hora, salida_cerca, salida_lejos, visita_cerca, visita_lejos, factor } = a;
          return { abierto: a.abierto || equipo, equipo, proyectos: await deCliente(db, yo.id), visitas: (await sinDescontar()).map(({ id, jardin: { cp, pueblo, direccion }, importe, firmado_el }) => ({ id, jardin: { cp, pueblo, direccion }, importe, firmado_el })), tarifa: { hora, salida_cerca, salida_lejos, visita_cerca, visita_lejos, factor: Number(factor) }, jardines, servicios: servicios.map(({ jardinero_id, calculado, customer_id, sin_fotos, jardin_id, ...s }) => ({ ...s, cambio: s.cambio && { ...s.cambio, firma: undefined } })) };
        },
        async huecos() {
          if (b.id) { const s = equipo ? await uno() : await mio(); if (!s) no(404, 'No encontramos ese servicio.'); return { dias: (await libres({ minutos: s.minutos, viaje: s.viaje, zona: s.zona }, s.id)).dias }; }
          const j = leerJardin(b.jardin); const c = await conDescuento(b.tipo, j, calcular(b.tipo, j, a)); return { minutos: c.minutos, precio: c.precio, descuento: c.descuento, zona: c.zona, dias: (await libres(c)).dias };
        },
        async pedir() {
          const j = leerJardin(b.jardin); if (j.direccion.length < 4) no(400, 'Falta la dirección.'); if (!/^[+0-9 ]{9,18}$/.test(j.telefono)) no(400, 'Falta un teléfono para avisarte al llegar.');
          const c = await conDescuento(b.tipo, j, calcular(b.tipo, j, a)); const inicio = inicioDe();
          if (Number(b.precio) !== c.precio) no(409, 'El precio ha cambiado. Revísalo antes de confirmar.'); if (b.condiciones !== true) no(400, 'Falta aceptar las condiciones.');
          const pronto = pideInicio(inicio, +ahora); if (pronto && b.inicioExpreso !== true) no(400, 'Para ir antes de 14 días necesitamos que nos lo pidas marcando la casilla. Si no, elige una fecha más adelante.');
          const abiertos = (await leer(db.from('servicios_jardin').select('id, estado').eq('customer_id', yo.id).not('estado', 'in', '(firmado,rechazado,cancelado)'))).filter(abierto); if (abiertos.length >= MAX_ABIERTOS) no(409, 'Ya tienes tres citas abiertas. Cuando termine una, puedes pedir otra.');
          const [guardado] = await leer(db.from('jardines').upsert({ ...j, indicaciones: j.indicaciones || null, customer_id: yo.id, actualizado_el: ahora.toISOString() }, { onConflict: 'customer_id,cp,pueblo,direccion' }).select('id'));
          const s = await reservar(inicio, c, null, (x) => db.from('servicios_jardin').insert({ ...x, customer_id: yo.id, jardin_id: guardado.id, tipo: b.tipo, zona: c.zona, jardin: { ...j, km: c.km }, minutos: c.minutos, calculado: c.calculado, precio: c.precio, reserva: reservaDe(c.zona, a, c.precio), descuento: c.descuento, visita_id: c.visita_id, nota: texto(b.nota, 500) || null, condiciones: CONDICIONES_VERSION, inicio_expreso: pronto }).select(COLUMNAS));
          await avisarEquipo(db, b.tipo === 'visita' ? 'Nueva visita pedida' : 'Nuevo servicio pedido', `${j.pueblo}, ${j.m2} m². ${cuando(s.inicio)}.`, enviar);
          return { id: s.id };
        },
        async mover() {
          const s = equipo && b.equipo === true ? await delEquipo() : await mio(); const admin = b.equipo === true; if (!admin && !puedeCambiar(s, +ahora)) no(409, 'Faltan menos de 24 horas: llámanos y lo vemos.');
          if (!CAMBIOS.mover[0].includes(s.estado)) no(409, 'Este servicio ya no se puede mover.');
          const inicio = inicioDe(); const pronto = !admin && pideInicio(inicio, +ahora); if (pronto && b.inicioExpreso !== true) no(400, 'Para ir antes de 14 días necesitamos que nos lo pidas marcando la casilla.');
          const r = await reservar(inicio, { minutos: s.minutos, viaje: s.viaje, zona: s.zona }, s.id, (x) => db.from('servicios_jardin').update({ ...x, ...(pronto && { inicio_expreso: true }), estado: admin ? 'aceptado' : 'solicitado', aceptado_el: admin ? ahora.toISOString() : null }).eq('id', s.id).eq('estado', s.estado).select(COLUMNAS));
          if (admin) await proyectoDe(db, r); if (s.estado === 'aceptado') await avisarJardinero(db, jardineroDe(r), 'Una cita cambia de hora', `${r.jardin.pueblo}: ${cuando(r.inicio)}.`, enviar);
          if (admin) await avisarCliente(db, r, 'movido', enviar); else await avisarEquipo(db, 'Un cliente ha cambiado la hora', `${r.jardin.pueblo}: ${cuando(r.inicio)}. Hay que aceptarla.`, enviar);
          return { ok: true };
        },
        async cancelar() {
          const admin = b.equipo === true; const s = admin ? await delEquipo() : await mio(); if (!admin && !puedeCancelar(s, +ahora)) no(409, 'Faltan menos de 24 horas: llámanos y lo vemos.');
          const causa = admin ? texto(b.causa, 10) : llegamosTarde(s, +ahora) ? 'tarde' : 'cliente'; if (admin && !Object.hasOwn(CAUSAS, causa)) no(400, 'Elige por qué se cancela.');
          if (causa === 'ausente' && !esperaCumplida(s, +ahora)) no(409, `Marca que has llegado y espera ${ESPERA_MIN} minutos. Mientras, llámale.`);
          const r = await pasar(s, 'cancelar', { causa, retenido: cobroDe(s, causa, +ahora), motivo: texto(b.motivo, 300) || null, cerrado_el: ahora.toISOString() });
          await apuntarHoras(db, r, jardineroDe(r), ahora); if (s.estado !== 'solicitado') await avisarJardinero(db, jardineroDe(r), 'Cita cancelada', `${r.jardin.pueblo}, ${cuando(r.inicio)}.`, enviar);
          if (admin) await avisarCliente(db, r, 'cancelado', enviar); else await avisarEquipo(db, 'Cita cancelada', `${r.jardin.pueblo}, ${cuando(r.inicio)}.`, enviar); return { ok: true };
        },
        async firmar() {
          const admin = b.equipo === true; const s = admin ? await delEquipo() : await mio(); const { firma, nombre } = firmaDe();
          if (s.estado !== 'terminado') no(409, 'Este parte ya no está pendiente de firma.');
          const [cliente] = admin ? await leer(db.from('customers').select('id, nombre, email, numero_socio').eq('id', s.customer_id)) : [yo];
          const documento = documentoDe(s, cliente, { nombre, donde: admin ? 'móvil del jardinero' : 'móvil del cliente' }, ahora, await fotosDe(s)); const huella = huellaDe(documento, firma);
          const r = await pasar(s, 'firmar', { firma, documento, huella, firmado_el: ahora.toISOString(), cerrado_el: ahora.toISOString() });
          const sale = await escribir(cliente.email, correoParte(documento, huella), firma); if (sale) await db.from('servicios_jardin').update({ email_el: ahora.toISOString() }).eq('id', r.id);
          if (!admin) await avisarEquipo(db, 'Parte firmado', `${documento.parte}, ${r.jardin.pueblo}.`, enviar); return { ok: true, correo: sale };
        },
        async parte() {
          const s = b.equipo === true ? await delEquipo() : await mio(); const [x] = await leer(db.from('servicios_jardin').select('documento, huella, firma').eq('id', s.id)); if (!x.documento) no(404, 'Todavía no hay parte firmado.'); return x;
        },
        async fotos() {
          const s = b.equipo === true ? await delEquipo() : await mio(); const f = await fotosDe(s); if (!f.length) return { fotos: [] };
          const { data, error } = await db.storage.from(CUBO).createSignedUrls(f.map((x) => x.ruta), 3600); if (error) throw new Error(error.message);
          return { fotos: f.map((x, i) => ({ id: x.id, fase: x.fase, url: data[i]?.signedUrl })).filter((x) => x.url) };
        },
        async decidir() {
          const aqui = b.equipo === true; const s = aqui ? await delEquipo() : await mio(); if (s.estado !== 'en_casa' || !pendienteDeCambio(s)) no(409, 'Ya no hay nada que decidir en esta cita.');
          const { decision } = b; if (!['acepta', 'reservado', 'no'].includes(decision)) no(400, 'Elige una opción.'); if (decision === 'acepta' && s.cambio.precio === null) no(409, 'Este trabajo necesita antes una visita.');
          const cambio = { ...s.cambio, decision, decidido_el: ahora.toISOString(), decidido_en: aqui ? 'móvil del jardinero' : 'móvil del cliente', ...(aqui && firmaDe()) };
          let nuevo = { cambio };
          if (decision === 'acepta') { const t = sitio(s.inicio, { minutos: cambio.minutos, viaje: s.viaje }); nuevo = { cambio, precio_pedido: s.precio, precio: cambio.precio, minutos: cambio.minutos, calculado: cambio.calculado, jardin: { ...s.jardin, ...cambio.jardin }, fin: t.fin, hasta: t.hasta }; }
          if (decision === 'no') nuevo = { cambio, estado: 'cancelado', causa: 'cliente', retenido: cobroDe(s, 'cliente', +ahora), motivo: 'El jardín no era como en la solicitud y el cliente prefirió no seguir.', cerrado_el: ahora.toISOString() };
          const { data, error } = await db.from('servicios_jardin').update(nuevo).eq('id', s.id).eq('estado', 'en_casa').eq('cambio->>pedido_el', s.cambio.pedido_el).is('cambio->>decision', null).select(COLUMNAS);
          if (error?.code === '23P01') no(409, 'Con ese tiempo se pisaría la cita siguiente. Elegid solo lo reservado, o que la oficina la mueva.'); if (error) throw new Error(error.message); if (!data.length) no(409, 'Este servicio ya ha cambiado. Actualiza la pantalla.');
          if (decision === 'no') await apuntarHoras(db, data[0], jardineroDe(s), ahora);
          if (decision === 'acepta') await leer(db.from('jardines').update(cambio.jardin).eq('customer_id', s.customer_id).eq('cp', s.jardin.cp).eq('pueblo', s.jardin.pueblo).eq('direccion', s.jardin.direccion).select('id'));
          if (!aqui) await avisarJardinero(db, jardineroDe(s), { acepta: 'El cliente acepta el cambio', reservado: 'El cliente prefiere solo lo reservado', no: 'El cliente prefiere no seguir' }[decision], `${s.jardin.direccion}, ${s.jardin.pueblo}.`, enviar);
          return { ok: true };
        },
        async reclamar() {
          const s = await mio(); if (!puedeReclamar(s, +ahora)) no(409, 'Esta cita ya no se puede reclamar desde la app. Llámanos y lo vemos.'); const { falta } = b; if (!Object.hasOwn(FALTAS, falta)) no(400, 'Elige qué ha pasado.');
          const { data, error } = await db.from('servicios_jardin').update({ reclamacion: { falta, nota: texto(b.nota, 500), pedido_el: ahora.toISOString(), resuelta_el: null } }).eq('id', s.id).is('reclamacion', null).select('id'); if (error) throw new Error(error.message); if (!data.length) no(409, 'Ya nos lo habías contado. Lo estamos mirando.');
          await avisarEquipo(db, 'Un cliente reclama la reserva', `${s.jardin.pueblo}: ${FALTAS[falta].toLowerCase()}.`, enviar); return { ok: true };
        },
        // ─── Jardinero ───
        async foto_pedir() {
          const s = await delEquipo(); const fase = texto(b.fase, 10); if (!Object.hasOwn(FASES, fase)) no(400, 'Falta saber de qué es la foto.'); if (!FASES[fase].includes(s.estado)) no(409, 'Ahora no se pueden subir esas fotos.');
          if ((await fotosDe(s)).filter((f) => f.fase === fase).length >= MAX_FOTOS) no(409, `Son ${MAX_FOTOS} fotos como mucho.`);
          const id = randomUUID(); const ruta = `${s.customer_id}/${s.id}/${id}.jpg`; const { data, error } = await db.storage.from(CUBO).createSignedUploadUrl(ruta); if (error) throw new Error(error.message);
          await leer(db.from('servicio_fotos').insert({ id, servicio_id: s.id, fase, ruta, subida_por: yo.id }).select('id')); return { foto: id, ruta, permiso: data.token };
        },
        async foto_lista() {
          const s = await delEquipo(); const [f] = await leer(db.from('servicio_fotos').select('id, ruta, fase').eq('id', texto(b.foto, 40)).eq('servicio_id', s.id)); if (!f) no(404, 'No encontramos esa foto.');
          const corte = f.ruta.lastIndexOf('/'); const { data, error } = await db.storage.from(CUBO).list(f.ruta.slice(0, corte), { search: f.ruta.slice(corte + 1) }); if (error) throw new Error(error.message); if (!data.length) no(409, 'La foto no ha llegado. Súbela otra vez.');
          await leer(db.from('servicio_fotos').update({ lista: true }).eq('id', f.id).select('id')); return { ok: true };
        },
        async foto_quitar() {
          const s = await delEquipo(); const [f] = await leer(db.from('servicio_fotos').select('id, ruta, fase').eq('id', texto(b.foto, 40)).eq('servicio_id', s.id)); if (!f) no(404, 'No encontramos esa foto.'); if (!FASES[f.fase].includes(s.estado) || (f.fase === 'distinto' && s.cambio)) no(409, 'Esta foto ya no se puede quitar.');
          await leer(db.from('servicio_fotos').delete().eq('id', f.id).select('id')); const { error } = await db.storage.from(CUBO).remove([f.ruta]); if (error) console.error('[servicios] foto sin borrar:', error.message); return { ok: true };
        },
        async distinto() {
          const s = await delEquipo(); if (s.estado !== 'en_casa') no(409, 'Esto se avisa al llegar, antes de empezar.'); if (s.presupuesto_id) no(409, 'Este trabajo va con un presupuesto: llama a la oficina para que mande otro.'); if (s.tipo !== 'servicio') no(409, 'En una visita no hace falta: apunta las medidas al terminar.'); if (s.cambio?.decision) no(409, 'El cliente ya decidió sobre este cambio.');
          const que = texto(b.que, 60); if (!DIFERENCIAS.includes(que)) no(400, 'Elige qué es distinto.'); if (!(await fotosDe(s)).some((f) => f.fase === 'distinto')) no(409, 'Haz al menos una foto de lo que es distinto.');
          const { m2, cesped, seto, altura, estado } = leerJardin({ ...s.jardin, ...b.jardin }); const jardin = { m2, cesped, seto, altura, estado }; const t = calcularTiempo(jardin, Number(a.factor)); // el precio sale de la misma cuenta que usó el cliente: nadie lo pone a mano
          const cambio = { que, nota: texto(b.nota, 500), jardin, precio: t.visita ? null : Math.max(Number(s.reserva), precioDe('servicio', t.minutos, s.zona, a) - Number(s.descuento)), minutos: t.minutos ?? null, calculado: t.calculado ?? null, motivo: t.visita || null, decision: null, pedido_el: ahora.toISOString() };
          if (cambio.minutos > s.minutos) { const x = sitio(s.inicio, { minutos: cambio.minutos, viaje: s.viaje }); const choca = await leer(db.from('servicios_jardin').select('id').eq('jardinero_id', s.jardinero_id).neq('id', s.id).not('estado', 'in', '(rechazado,cancelado)').lt('desde', x.hasta).gt('hasta', x.desde)); cambio.choca = choca.length > 0; }
          const [r] = await leer(db.from('servicios_jardin').update({ cambio }).eq('id', s.id).eq('estado', 'en_casa').select(COLUMNAS)); if (!r) no(409, 'Este servicio ya ha cambiado. Actualiza la pantalla.');
          await avisarCliente(db, r, 'distinto', enviar); if (!yo.es_admin) await avisarEquipo(db, 'Un jardín no es como en la solicitud', `${s.jardin.pueblo}: ${que.toLowerCase()}.${cambio.choca ? ' Con el tiempo nuevo se pisa la cita siguiente.' : ''}`, enviar); return { precio: cambio.precio, minutos: cambio.minutos, choca: cambio.choca || false };
        },
        async nota_sitio() { const s = await delEquipo(); await leer(db.from('jardines').update({ nota_equipo: texto(b.nota, 500) || null }).eq('customer_id', s.customer_id).eq('cp', s.jardin.cp).eq('pueblo', s.jardin.pueblo).eq('direccion', s.jardin.direccion).select('id')); return { ok: true }; },
        // ─── Equipo ───
        async agenda() {
          if (!equipo) no(403, 'Solo para el equipo.'); const hoy = enMadrid(ahora).dia;
          let q = db.from('servicios_jardin').select(`${COLUMNAS}, cliente:customers(nombre, numero_socio), sitio:jardines(nota_equipo)`).not('estado', 'in', '(rechazado,cancelado)').gte('inicio', `${sumarDias(hoy, yo.es_admin && b.mias !== true ? -14 : -2)}T00:00:00Z`).order('inicio').limit(300);
          if (!yo.es_admin || b.mias === true) q = q.eq('jardinero_id', soy?.id || '00000000-0000-0000-0000-000000000000').in('estado', ['aceptado', 'de_camino', 'en_casa', 'en_marcha', 'terminado', 'firmado']).lte('inicio', `${sumarDias(hoy, 15)}T00:00:00Z`); // cada jardinero, solo lo suyo y solo dos semanas
          const [citas, cerrados, hechos] = await Promise.all([leer(q), leer(db.from('jardineria_cerrados').select('dia, motivo').gte('dia', hoy).order('dia')), yo.es_admin ? leer(db.from('servicios_jardin').select('calculado, empezado_el, terminado_el').eq('estado', 'firmado').eq('tipo', 'servicio').order('inicio', { ascending: false }).limit(50)) : []]);
          const cerradas = yo.es_admin && b.mias !== true ? await leer(db.from('servicios_jardin').select(`${COLUMNAS}, cliente:customers(nombre, numero_socio)`).or('estado.eq.cancelado,reclamacion.not.is.null,and(tipo.eq.visita,estado.eq.firmado,reserva_estado.eq.pendiente)').gte('inicio', `${sumarDias(hoy, -120)}T00:00:00Z`).order('inicio', { ascending: false }).limit(200)) : [];
          const revisar = cerradas.filter((c) => (c.reclamacion && !c.reclamacion.resuelta_el) || dineroPendiente(c)).map((c) => ({ ...c, cambio: c.cambio && { ...c.cambio, firma: undefined } }));
          return { hoy, revisar, admin: yo.es_admin === true, yo: soy ? { id: soy.id, nombre: soy.nombre } : null, abierto: a.abierto, citas: citas.map((c) => ({ ...c, cambio: c.cambio && { ...c.cambio, firma: undefined } })), cerrados, jardineros: jardineros.map(({ id, nombre }) => ({ id, nombre })), factor: Number(a.factor), desviacion: desviacion(hechos.map((h) => ({ calculado: h.calculado, reales: (new Date(h.terminado_el) - new Date(h.empezado_el)) / 60000 }))) };
        },
        async aceptar() { soloAdmin(); const r = await pasar(await delEquipo(), 'aceptar', { aceptado_el: ahora.toISOString() }); await proyectoDe(db, r); const [c] = await leer(db.from('customers').select('nombre, email').eq('id', r.customer_id)); await avisarCliente(db, r, 'aceptado', enviar); await escribir(c.email, correoCita(r, c)); await avisarJardinero(db, jardineroDe(r), 'Tienes una cita nueva', `${r.jardin.pueblo}, ${cuando(r.inicio)}.`, enviar); return { ok: true }; },
        async rechazar() { soloAdmin(); const r = await pasar(await delEquipo(), 'rechazar', { motivo: texto(b.motivo, 300) || null, cerrado_el: ahora.toISOString() }); await avisarCliente(db, r, 'rechazado', enviar); return { ok: true }; },
        async camino() { const r = await pasar(await delEquipo(), 'camino', { camino_el: ahora.toISOString() }); await avisarCliente(db, r, 'de_camino', enviar); return { ok: true }; },
        async llegar() { const r = await pasar(await delEquipo(), 'llegar', { llegado_el: ahora.toISOString() }); await avisarCliente(db, r, 'en_casa', enviar); return { ok: true }; },
        async empezar() { const s = await delEquipo(); if (s.estado === 'en_casa' && pendienteDeCambio(s)) no(409, 'Espera a que el cliente decida sobre el cambio.'); const sin_fotos = s.estado === 'en_casa' ? await exigirFoto(s, 'antes') : null; await pasar(s, 'empezar', { empezado_el: ahora.toISOString(), sin_fotos }); return { ok: true }; },
        async terminar() {
          const s = await delEquipo(); const hecho = [...new Set(Array.isArray(b.hecho) ? b.hecho : [])].filter((x) => TAREAS.includes(x)); if (!hecho.length) no(400, 'Marca lo que se ha hecho.');
          const importe = b.importe === undefined ? Number(s.precio) : Number(b.importe); if (!(importe >= 0 && importe <= Number(s.precio))) no(400, 'El importe no puede pasar del precio que aceptó el cliente.');
          const sinFotos = s.estado === 'en_marcha' && s.tipo === 'servicio' ? await exigirFoto(s, 'despues') : null;
          const r = await pasar(s, 'terminar', { terminado_el: ahora.toISOString(), ...(sinFotos && { sin_fotos: sinFotos }), hecho, resumen: texto(b.resumen, 1000) || null, importe }); await apuntarHoras(db, r, jardineroDe(r), ahora); await avisarCliente(db, r, 'terminado', enviar); return { ok: true };
        },
        /** Mientras la app no cobra, el dinero se mueve a mano y aquí se apunta. */
        async reserva() { soloAdmin(); const s = await delEquipo(); const estado = texto(b.estado, 10); if (!['pendiente', 'pagada', 'devuelta'].includes(estado)) no(400, 'No sé qué hacer con eso.'); await leer(db.from('servicios_jardin').update({ reserva_estado: estado }).eq('id', s.id).select('id')); return { ok: true }; },
        /** Con razón del cliente, la reserva no se cobra. En una cita firmada el parte no se toca: se apunta que hay que devolverla. */
        async resolver() {
          soloAdmin(); const s = await delEquipo(); if (!s.reclamacion || s.reclamacion.resuelta_el) no(409, 'Aquí no hay nada que resolver.'); const respuesta = texto(b.respuesta, 500); if (respuesta.length < 5) no(400, 'Escribe qué le contestamos.'); const favor = b.favor === true;
          const [r] = await leer(db.from('servicios_jardin').update({ reclamacion: { ...s.reclamacion, favor, respuesta, resuelta_el: ahora.toISOString() }, ...(favor && s.estado === 'cancelado' && { retenido: 0 }) }).eq('id', s.id).select(COLUMNAS)); await avisarCliente(db, r, 'resuelta', enviar); return { ok: true };
        },
        async abrir() { soloAdmin(); if (typeof b.abierto !== 'boolean') no(400, 'No sé qué hacer con eso.'); await leer(db.from('jardineria_ajustes').update({ abierto: b.abierto }).eq('id', true).select('id')); return { ok: true }; },
        async cerrar_dia() { soloAdmin(); const dia = texto(b.dia, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(Date.parse(dia))) no(400, 'Elige un día.'); await leer(db.from('jardineria_cerrados').upsert({ dia, motivo: texto(b.motivo, 80) || null }, { onConflict: 'dia' }).select('dia')); return { ok: true }; },
        async abrir_dia() { soloAdmin(); await leer(db.from('jardineria_cerrados').delete().eq('dia', texto(b.dia, 10)).select('dia')); return { ok: true }; },
        async asignar() {
          soloAdmin(); const s = await delEquipo(); if (!['solicitado', 'aceptado'].includes(s.estado)) no(409, 'Esta cita ya está en marcha: no se puede cambiar de jardinero.');
          const pueden = (await libres({ minutos: s.minutos, viaje: s.viaje, zona: s.zona }, s.id, { ...a, antelacion_h: 0, dias_vista: 180 })).quien(new Date(s.inicio).toISOString()); if (!b.jardinero) return { pueden: jardineros.filter((j) => pueden.includes(j.id)).map(({ id, nombre }) => ({ id, nombre })) };
          if (!pueden.includes(b.jardinero)) no(409, 'Ese jardinero no está libre a esa hora.'); const { data, error } = await db.from('servicios_jardin').update({ jardinero_id: b.jardinero }).eq('id', s.id).eq('estado', s.estado).select(COLUMNAS); if (error?.code === '23P01') no(409, 'Ese jardinero no está libre a esa hora.'); if (error) throw new Error(error.message); if (!data.length) no(409, 'Este servicio ya ha cambiado. Actualiza la pantalla.');
          if (s.estado === 'aceptado' && b.jardinero !== s.jardinero_id) { await avisarJardinero(db, jardineroDe(s), 'Una cita pasa a otro compañero', `${s.jardin.pueblo}, ${cuando(s.inicio)}.`, enviar); await avisarJardinero(db, jardineroDe(data[0]), 'Tienes una cita nueva', `${s.jardin.pueblo}, ${cuando(s.inicio)}.`, enviar); } return { ok: true };
        },
        // ─── Configuración ───
        async config() {
          soloAdmin(); const hoy = enMadrid(ahora).dia; const [ausencias, cerrados] = await Promise.all([leer(db.from('jardineros_ausencias').select('*').gte('hasta', hoy).order('desde')), leer(db.from('jardineria_cerrados').select('dia, motivo').gte('dia', hoy).order('dia'))]);
          return { hoy, ajustes: a, cerrados, jardineros: jardineros.map(({ customer_id, ...j }) => ({ ...j, conCuenta: Boolean(customer_id), ausencias: ausencias.filter((x) => x.jardinero_id === j.id) })) };
        },
        async config_guardar() {
          soloAdmin(); const n = (v, min, max, que) => { const x = Number(v); if (!(Number.isFinite(x) && x >= min && x <= max)) no(400, `Revisa ${que}.`); return x; }; const dias = (v, que) => { const d = [...new Set(Array.isArray(v) ? v.map(Number) : [])].filter((x) => x >= 1 && x <= 7).sort(); if (!d.length) no(400, `Marca al menos un día en ${que}.`); return d; }; const x = b.ajustes || {};
          const r = { dias: dias(x.dias, 'los días de servicio'), dias_lejos: dias(x.dias_lejos, 'los días de la zona lejana'), abre: n(x.abre, 0, 1380, 'la hora de empezar'), cierra: n(x.cierra, 60, 1440, 'la hora de acabar'), comida_ini: n(x.comida_ini, 0, 1440, 'la comida'), comida_fin: n(x.comida_fin, 0, 1440, 'la comida'), antelacion_h: n(x.antelacion_h, 0, 720, 'la antelación'), dias_vista: n(x.dias_vista, 7, 180, 'hasta cuándo se puede reservar'),
            hora: n(x.hora, 1, 500, 'el precio por hora'), salida_cerca: n(x.salida_cerca, 0, 500, 'el desplazamiento'), salida_lejos: n(x.salida_lejos, 0, 500, 'el desplazamiento'), visita_cerca: n(x.visita_cerca, 0, 500, 'el precio de la visita'), visita_lejos: n(x.visita_lejos, 0, 500, 'el precio de la visita') };
          if (!(r.abre < r.comida_ini && r.comida_ini < r.comida_fin && r.comida_fin < r.cierra)) no(400, 'Las horas no cuadran: empezar, comida y acabar van en ese orden.'); await leer(db.from('jardineria_ajustes').update(r).eq('id', true).select('id')); return { ok: true };
        },
        async jardinero_guardar() {
          soloAdmin(); const x = b.jardinero || {}; const nombre = texto(x.nombre, 60); const email = texto(x.email, 120).toLowerCase() || null; if (!nombre) no(400, 'Falta el nombre.'); if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) no(400, 'Revisa el correo.');
          const suyo = x.propio === true; const d = [...new Set(Array.isArray(x.dias) ? x.dias.map(Number) : [])].filter((k) => k >= 1 && k <= 7).sort(); if (suyo && (!d.length || !(x.abre >= 0 && x.abre < x.cierra && x.cierra <= 1440))) no(400, 'Revisa los días y las horas de su horario.');
          const r = { nombre, email, activo: x.activo !== false, dias: suyo ? d : null, abre: suyo ? Number(x.abre) : null, cierra: suyo ? Number(x.cierra) : null }; if (x.coste_hora !== undefined) { const ch = x.coste_hora === '' || x.coste_hora === null ? null : Number(x.coste_hora); if (ch !== null && !(ch > 0 && ch < 500)) no(400, 'Revisa el coste por hora.'); r.coste_hora = ch; } const { data, error } = x.id ? await db.from('jardineros').update(r).eq('id', x.id).select('id, customer_id') : await db.from('jardineros').insert(r).select('id, customer_id');
          if (error?.code === '23505') no(409, 'Ya hay un jardinero con ese correo.'); if (error) throw new Error(error.message); if (!data.length) no(404, 'No encontramos a ese jardinero.');
          const quedan = r.activo ? [] : await leer(db.from('servicios_jardin').select('id').eq('jardinero_id', data[0].id).in('estado', ['solicitado', 'aceptado'])); return { id: data[0].id, conCuenta: Boolean(data[0].customer_id), afectadas: quedan.length };
        },
        async ausencia_poner() {
          soloAdmin(); const f = (v) => { const t = texto(v, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(Date.parse(t))) no(400, 'Elige desde y hasta qué día.'); return t; }; const desde = f(b.desde); const hasta = f(b.hasta); if (hasta < desde) no(400, 'El último día va antes que el primero.'); if (!jardineros.some((j) => j.id === b.jardinero)) no(404, 'No encontramos a ese jardinero.');
          await leer(db.from('jardineros_ausencias').insert({ jardinero_id: b.jardinero, desde, hasta, motivo: texto(b.motivo, 80) || null }).select('id'));
          const citas = await leer(db.from('servicios_jardin').select('id, inicio').eq('jardinero_id', b.jardinero).in('estado', ['solicitado', 'aceptado']).gte('inicio', `${sumarDias(desde, -1)}T00:00:00Z`).lte('inicio', `${sumarDias(hasta, 1)}T23:59:59Z`)); return { afectadas: citas.filter((c) => { const d = enMadrid(c.inicio).dia; return d >= desde && d <= hasta; }).length };
        },
        async ausencia_quitar() { soloAdmin(); await leer(db.from('jardineros_ausencias').delete().eq('id', texto(b.ausencia, 40)).select('id')); return { ok: true }; },
        ...accionesProyectos({ db, b, yo, ahora, no, texto, soloAdmin, delEquipo, enviar, escribir, libres, sitio, jardineros, visitasLibres: sinDescontar, columnas: COLUMNAS }),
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
