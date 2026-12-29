import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCustomer } from '../context/CustomerContext';
import { cargarSelva, guardarRespuesta, crearZona, cambiarZona, borrarZona, crearPlanta, cambiarPlanta, guardarCP, ponerFoto, apartarCompra } from './plantas';
import { avisoDeSitio, cuantasNecesitan, estadoDe, hoyISO, loQuePide, proximo, tareasDeHoy } from './cuidados';
import { anotarVisto, numeroEnIcono } from './avisos';
import { conAviso } from './casa';
import { iguales, nombreComun, nombreLibre } from './nombres';
import { compartida, hechoPorOtro, nombreEnCasa, seAdelanto } from './casa-datos';

const VACIA = { plantas: [], mias: {}, zonas: [], especies: [], flores: [], fotos: {}, catalogo: [], casa: null, hechosHoy: [], porPoner: [] };
export const NO_GUARDADO = 'No se ha podido guardar. Mira tu conexión y prueba otra vez.';
/** Lo que se le dice cuando algo falla: el motivo si se sabe; si no, el de siempre. */
export const porQue = (e) => e?.aviso || NO_GUARDADO;

/** Las plantas del cliente y todo lo que se puede hacer con ellas. */
export function useSelva() {
  const { customer, refreshCustomer, setPendientes } = useCustomer();
  const [d, setD] = useState(VACIA); const [cargando, setCargando] = useState(true); const [error, setError] = useState('');
  const hoy = hoyISO(); const yo = customer?.id; const suCP = customer?.codigo_postal || null; const cp = d.casa?.cp || suCP;

  const cargar = useCallback(async () => {
    if (!customer?.id) { setCargando(false); return; }
    try { const nuevo = await cargarSelva(customer.id); setD(nuevo); setError(''); return nuevo; } catch (e) { console.error('[selva]', e.message); setError('No hemos podido cargar tus plantas.'); } finally { setCargando(false); }
  }, [customer?.id]);
  useEffect(() => { cargar(); }, [cargar]);
  // En el móvil la app se queda abierta por detrás: al volver a ella se pone al día.
  useEffect(() => { const volver = () => { if (document.visibilityState === 'visible') cargar(); }; document.addEventListener('visibilitychange', volver); return () => document.removeEventListener('visibilitychange', volver); }, [cargar]);
  useEffect(() => { if (customer?.id && d.plantas.length) anotarVisto(); }, [customer?.id, d.plantas.length > 0, hoy]); // eslint-disable-line react-hooks/exhaustive-deps

  const contexto = useCallback((p) => ({ especie: d.especies.find((e) => e.slug === p.especie), zona: d.zonas.find((z) => z.id === p.zona_id), cp, hoy }), [d.especies, d.zonas, cp, hoy]);
  const poner = (p) => setD((x) => ({ ...x, plantas: x.plantas.some((q) => q.id === p.id) ? x.plantas.map((q) => (q.id === p.id ? p : q)) : [...x.plantas, p] }));
  const tareas = useMemo(() => tareasDeHoy({ ...d, cp, hoy }), [d, cp, hoy]);

  // Si otra persona se ha adelantado, se dice quién ha sido y se pone todo al día.
  const contarlo = async (e) => { if (!e.adelantado) throw e; const nuevo = await cargar(); throw Object.assign(conAviso(seAdelanto(e.ultimo, nuevo?.casa || d.casa, yo)), { adelantado: true }); };

  const cuantas = cuantasNecesitan(tareas);
  useEffect(() => { if (cargando || error) return; setPendientes(cuantas); numeroEnIcono(cuantas); }, [cuantas, cargando, error, setPendientes]);

  return {
    ...d, hoy, cp, suCP, yo, cargando, error, cargar, tareas, contexto,
    foto: (p) => (d.mias[p.id] ? { nombre: p.nombre, imagen_url: d.mias[p.id] } : null) || d.catalogo.find((x) => x.id === p.product_id) || d.fotos[p.especie] || null,
    estado: (p) => estadoDe(p, contexto(p)), proximo: (p) => proximo(p, contexto(p)), pide: (p) => loQuePide(p, contexto(p), tareas), cuantas, sitio: (p) => avisoDeSitio(contexto(p)),
    compartida: compartida(d.casa), nombreDe: (id) => (id === yo ? null : nombreEnCasa(d.casa, id)), otroHoy: (p) => hechoPorOtro(d.hechosHoy, p.id, d.casa, yo),
    /** Guarda la respuesta y devuelve cómo deshacerla. */
    async responder(p, que, datos = {}) {
      const r = await guardarRespuesta(p, que, { ...contexto(p), ...datos }, yo).catch(contarlo);
      if (que === 'baja') setD((x) => ({ ...x, plantas: x.plantas.filter((q) => q.id !== p.id) })); else poner(r.planta);
      return { planta: r.planta, deshacer: async () => poner(await r.deshacer().catch(contarlo)) };
    },
    async nuevaZona(z) { const zona = await crearZona(customer.id, z); setD((x) => ({ ...x, zonas: [...x.zonas, zona] })); return zona; },
    async editarZona(id, z) { const zona = await cambiarZona(id, z); setD((x) => ({ ...x, zonas: x.zonas.map((q) => (q.id === id ? zona : q)) })); },
    async quitarZona(id) { await borrarZona(id); setD((x) => ({ ...x, zonas: x.zonas.filter((q) => q.id !== id), plantas: x.plantas.map((p) => (p.zona_id === id ? { ...p, zona_id: null } : p)) })); },
    iguales: (p) => iguales(d.plantas, p),
    async nuevaPlanta(p) { const planta = await crearPlanta(customer.id, { ...p, nombre: nombreLibre(d.plantas, p.nombre), desde: hoy }); poner(planta); return planta; },
    /** «Tengo otra igual»: la misma especie, con su propio nombre y su propio riego. */
    async otraIgual(p) { const planta = await crearPlanta(yo, { nombre: nombreLibre(d.plantas, nombreComun(p, contexto(p).especie)), especie: p.especie, agua: p.agua, product_id: p.product_id, desde: hoy }); poner(planta); return planta; },
    /** Un grupo apuntado como una sola pasa a ser varias plantas. De una en una: si algo falla a medias, no sobra ni falta ninguna. */
    async separar(p) {
      const base = nombreComun(p, contexto(p).especie); const todas = [...d.plantas]; let grupo = p;
      while (grupo.unidades > 1) {
        const copia = await crearPlanta(yo, { nombre: nombreLibre(todas, base), especie: p.especie, agua: p.agua, product_id: p.product_id, zona_id: p.zona_id, maceta: p.maceta, desde: p.desde });
        grupo = await cambiarPlanta(p.id, { unidades: grupo.unidades - 1 }); poner(grupo);
        const lista = await cambiarPlanta(copia.id, { ultimo_riego: p.ultimo_riego, ultimo_abono: p.ultimo_abono, ultima_maceta: p.ultima_maceta, ultima_mirada: p.ultima_mirada, ritmo: p.ritmo, aplazado: p.aplazado }); poner(lista); todas.push(lista);
      }
    },
    /** Una planta comprada, en una casa compartida: se pone solo si quien la compró quiere. */
    async ponerCompra(c) { const planta = await crearPlanta(yo, c); setD((x) => ({ ...x, porPoner: x.porPoner.filter((q) => q.compra !== c.compra) })); poner(planta); },
    apartarCompra(c) { apartarCompra(c.compra); setD((x) => ({ ...x, porPoner: x.porPoner.filter((q) => q.compra !== c.compra) })); },
    async editarPlanta(id, p) { poner(await cambiarPlanta(id, p)); },
    async ponerFoto(p, file) { const r = await ponerFoto(p, file); setD((x) => ({ ...x, mias: { ...x.mias, [p.id]: r.src } })); poner(r.planta); },
    async ponerCP(v) { await guardarCP(customer.id, v); await refreshCustomer(); cargar(); },
  };
}
