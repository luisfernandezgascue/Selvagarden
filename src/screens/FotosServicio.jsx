import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';
import { pedirServicio } from '../lib/servicios-datos';
import { subirFoto } from '../lib/servicio-fotos';

/** Las fotos de un servicio, con su enlace de una hora. */
export function useFotos(s, equipo) {
  const [fotos, setFotos] = useState(null);
  const cargar = useCallback(async () => { try { setFotos((await pedirServicio('fotos', { id: s.id, equipo })).fotos); } catch (e) { console.error('[fotos servicio]', e.message); setFotos((f) => f || []); } }, [s.id, equipo]);
  useEffect(() => { cargar(); }, [cargar, s.estado, s.cambio?.pedido_el]); // el aviso de «no es como en la solicitud» llega sin cambiar de estado
  return { fotos: fotos || [], cargadas: fotos !== null, cargar };
}
const QUE = { antes: 'antes', distinto: 'diferencia', despues: 'después' };

/** Ver en pequeño y abrir en grande. */
export function VerFotos({ titulo, fotos }) {
  const [grande, setGrande] = useState(null); const cerrar = useRef(null); useEffect(() => { if (grande) cerrar.current?.focus(); }, [grande]);
  if (!fotos.length) return null;
  return <>{titulo && <h2>{titulo}</h2>}<div className="sf">{fotos.map((f, i) => <button key={f.id} type="button" aria-label={`Ampliar foto ${i + 1}, ${QUE[f.fase]}`} onClick={() => setGrande(f)}><img src={f.url} alt="" loading="lazy"/></button>)}</div>
    {grande && <div className="sf-grande" role="dialog" aria-modal="true" aria-label="Foto en grande" onClick={() => setGrande(null)} onKeyDown={(e) => e.key === 'Escape' && setGrande(null)}><button ref={cerrar} type="button" aria-label="Cerrar"><Icon.Close size={24}/></button><img src={grande.url} alt={`Foto, ${QUE[grande.fase]}`}/></div>}</>;
}

/** Para el jardinero: hacer, ver y quitar fotos de un momento del servicio. */
export function HacerFotos({ s, fase, fotos, cargar, quitar = true }) {
  const [subiendo, setSubiendo] = useState(0); const [error, setError] = useState(''); const suyas = fotos.filter((f) => f.fase === fase);
  async function subir(e) {
    const archivos = [...e.target.files]; e.target.value = ''; setError(''); setSubiendo(archivos.length);
    for (const a of archivos) { try { await subirFoto(s.id, fase, a); } catch (x) { setError(x.message); } setSubiendo((n) => n - 1); }
    await cargar();
  }
  async function borrar(f) { setError(''); try { await pedirServicio('foto_quitar', { id: s.id, foto: f.id }); await cargar(); } catch (e) { setError(e.message); } }
  return <><div className="sf">
    {suyas.map((f, i) => <div key={f.id}><img src={f.url} alt={`Foto ${i + 1}, ${QUE[fase]}`}/>{quitar && <button type="button" className="quitar" aria-label={`Quitar foto ${i + 1}`} onClick={() => borrar(f)}><Icon.Close size={18}/></button>}</div>)}
    <label className="poner"><Icon.Camera size={24}/><span>{subiendo ? `Subiendo ${subiendo}…` : suyas.length ? 'Otra foto' : 'Hacer foto'}</span><input type="file" accept="image/*" capture="environment" multiple disabled={subiendo > 0} onChange={subir}/></label>
  </div>{error && <p className="dis-error" role="alert" style={{ marginTop: 10 }}>{error}</p>}</>;
}
