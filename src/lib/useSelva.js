import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCustomer } from '../context/CustomerContext';
import { cargarSelva, guardarRespuesta, crearZona, cambiarZona, borrarZona, crearPlanta, cambiarPlanta, guardarCP, ponerFoto } from './plantas';
import { avisoDeSitio, cuantasNecesitan, estadoDe, hoyISO, loQuePide, proximo, tareasDeHoy } from './cuidados';
import { anotarVisto, numeroEnIcono } from './avisos';

const VACIA = { plantas: [], mias: {}, zonas: [], especies: [], flores: [], fotos: {}, catalogo: [] };
export const NO_GUARDADO = 'No se ha podido guardar. Mira tu conexión y prueba otra vez.';

/** Las plantas del cliente y todo lo que se puede hacer con ellas. */
export function useSelva() {
  const { customer, refreshCustomer, setPendientes } = useCustomer();
  const [d, setD] = useState(VACIA); const [cargando, setCargando] = useState(true); const [error, setError] = useState('');
  const hoy = hoyISO(); const cp = customer?.codigo_postal || null;

  const cargar = useCallback(async () => {
    if (!customer?.id) { setCargando(false); return; }
    try { setD(await cargarSelva(customer.id)); setError(''); } catch (e) { console.error('[selva]', e.message); setError('No hemos podido cargar tus plantas.'); } finally { setCargando(false); }
  }, [customer?.id]);
  useEffect(() => { cargar(); }, [cargar]);
  // En el móvil la app se queda abierta por detrás: al volver a ella se pone al día.
  useEffect(() => { const volver = () => { if (document.visibilityState === 'visible') cargar(); }; document.addEventListener('visibilitychange', volver); return () => document.removeEventListener('visibilitychange', volver); }, [cargar]);
  useEffect(() => { if (customer?.id && d.plantas.length) anotarVisto(); }, [customer?.id, d.plantas.length > 0, hoy]); // eslint-disable-line react-hooks/exhaustive-deps

  const contexto = useCallback((p) => ({ especie: d.especies.find((e) => e.slug === p.especie), zona: d.zonas.find((z) => z.id === p.zona_id), cp, hoy }), [d.especies, d.zonas, cp, hoy]);
  const poner = (p) => setD((x) => ({ ...x, plantas: x.plantas.some((q) => q.id === p.id) ? x.plantas.map((q) => (q.id === p.id ? p : q)) : [...x.plantas, p] }));
  const tareas = useMemo(() => tareasDeHoy({ ...d, cp, hoy }), [d, cp, hoy]);

  const cuantas = cuantasNecesitan(tareas);
  useEffect(() => { if (cargando || error) return; setPendientes(cuantas); numeroEnIcono(cuantas); }, [cuantas, cargando, error, setPendientes]);

  return {
    ...d, hoy, cp, cargando, error, cargar, tareas, contexto,
    foto: (p) => (d.mias[p.id] ? { nombre: p.nombre, imagen_url: d.mias[p.id] } : null) || d.catalogo.find((x) => x.id === p.product_id) || d.fotos[p.especie] || null,
    estado: (p) => estadoDe(p, contexto(p)), proximo: (p) => proximo(p, contexto(p)), pide: (p) => loQuePide(p, contexto(p), tareas), cuantas, sitio: (p) => avisoDeSitio(contexto(p)),
    /** Guarda la respuesta y devuelve cómo deshacerla. */
    async responder(p, que, datos = {}) {
      const r = await guardarRespuesta(p, que, { ...contexto(p), ...datos });
      if (que === 'baja') setD((x) => ({ ...x, plantas: x.plantas.filter((q) => q.id !== p.id) })); else poner(r.planta);
      return { planta: r.planta, deshacer: async () => { await r.deshacer(); poner(p); } };
    },
    async nuevaZona(z) { const zona = await crearZona(customer.id, z); setD((x) => ({ ...x, zonas: [...x.zonas, zona] })); return zona; },
    async editarZona(id, z) { const zona = await cambiarZona(id, z); setD((x) => ({ ...x, zonas: x.zonas.map((q) => (q.id === id ? zona : q)) })); },
    async quitarZona(id) { await borrarZona(id); setD((x) => ({ ...x, zonas: x.zonas.filter((q) => q.id !== id), plantas: x.plantas.map((p) => (p.zona_id === id ? { ...p, zona_id: null } : p)) })); },
    async nuevaPlanta(p) { const planta = await crearPlanta(customer.id, { ...p, desde: hoy }); poner(planta); return planta; },
    async editarPlanta(id, p) { poner(await cambiarPlanta(id, p)); },
    async ponerFoto(p, file) { const r = await ponerFoto(p, file); setD((x) => ({ ...x, mias: { ...x.mias, [p.id]: r.src } })); poner(r.planta); },
    async ponerCP(v) { await guardarCP(customer.id, v); await refreshCustomer(); },
  };
}
