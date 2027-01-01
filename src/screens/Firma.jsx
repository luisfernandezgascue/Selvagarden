import { useEffect, useRef, useState } from 'react';
import { diaTexto, enMadrid, horaTexto, textoConformidad } from '../lib/jardineria';
import { euros } from '../lib/precio';

/** Recuadro para firmar con el dedo. Avisa con la imagen cada vez que se levanta el dedo; null si está vacío. */
export function Lienzo({ cambia }) {
  const ref = useRef(null); const trazo = useRef({ dibujando: false, largo: 0, x: 0, y: 0 }); const [hay, setHay] = useState(false);
  useEffect(() => { const c = ref.current; const r = c.getBoundingClientRect(); const d = Math.min(window.devicePixelRatio || 1, 2); c.width = r.width * d; c.height = r.height * d; const k = c.getContext('2d'); k.scale(d, d); k.lineWidth = 2.4; k.lineCap = 'round'; k.lineJoin = 'round'; k.strokeStyle = '#1A1A1A'; }, []);
  const punto = (e) => { const r = ref.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const baja = (e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); const [x, y] = punto(e); Object.assign(trazo.current, { dibujando: true, x, y }); };
  const mueve = (e) => { const t = trazo.current; if (!t.dibujando) return; const [x, y] = punto(e); const k = ref.current.getContext('2d'); k.beginPath(); k.moveTo(t.x, t.y); k.lineTo(x, y); k.stroke(); t.largo += Math.hypot(x - t.x, y - t.y); t.x = x; t.y = y; if (!hay) setHay(true); };
  const sube = () => { const t = trazo.current; if (!t.dibujando) return; t.dibujando = false; cambia(t.largo > 40 ? ref.current.toDataURL('image/png') : null); };
  const borrar = () => { const c = ref.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); trazo.current.largo = 0; setHay(false); cambia(null); };
  return <div className="firma"><canvas ref={ref} aria-label="Firma aquí con el dedo" onPointerDown={baja} onPointerMove={mueve} onPointerUp={sube} onPointerCancel={sube}/>{!hay && <span aria-hidden="true">Firma aquí con el dedo</span>}<button type="button" className="suave" onClick={borrar} disabled={!hay}>Borrar y repetir</button></div>;
}

export function DatosParte({ d }) {
  return <dl className="mp-datos jn-datos"><div><dt>Día</dt><dd>{diaTexto(d.dia, { day: 'numeric', month: 'long', year: 'numeric' })}, de {d.empezado} a {d.terminado}</dd></div><div><dt>Dónde</dt><dd>{d.direccion}</dd></div><div><dt>Hecho</dt><dd>{d.hecho.join(', ')}</dd></div>{d.cambio && <div><dt>Cambio</dt><dd>{d.cambio.que}. {d.cambio.decision === 'acepta' ? `Precio nuevo aceptado; el primero era ${euros(d.cambio.precio_pedido)}.` : 'Solo lo reservado.'}</dd></div>}{d.resumen && <div><dt>Notas</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{d.resumen}</dd></div>}<div><dt>Importe</dt><dd>{d.presupuesto ? 'El del presupuesto que aceptaste' : <><b>{euros(d.importe)}</b>, con IVA</>}{d.pagado > 0 && <small>Ya has pagado {euros(d.pagado)} con la reserva</small>}</dd></div></dl>;
}
/** El mismo parte, antes de firmar. */
export const parteDe = (s) => { const min = (x) => horaTexto(enMadrid(x).min); return { dia: enMadrid(s.empezado_el).dia, empezado: min(s.empezado_el), terminado: min(s.terminado_el), direccion: `${s.jardin.direccion}, ${s.jardin.cp} ${s.jardin.pueblo}`, hecho: s.hecho, resumen: s.resumen, importe: s.importe, presupuesto: Boolean(s.presupuesto_id), pagado: s.reserva_estado === 'pagada' ? Number(s.reserva) : 0, ...(s.cambio && { cambio: { ...s.cambio, precio_pedido: s.precio_pedido } }) }; };

export function Firmar({ s, nombre: inicial = '', firmar }) {
  const [firma, setFirma] = useState(null); const [nombre, setNombre] = useState(inicial); const [enviando, setEnviando] = useState(false); const [error, setError] = useState('');
  async function enviar() { setEnviando(true); setError(''); try { await firmar({ firma, nombre: nombre.trim() }); } catch (e) { setError(e.message); setEnviando(false); } }
  return <>
    <DatosParte d={parteDe(s)}/>
    <p className="jn-texto">{textoConformidad(s.importe, Boolean(s.presupuesto_id))}</p>
    <label className="jn-campo">Nombre de quien firma<input type="text" autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)}/></label>
    <Lienzo cambia={setFirma}/>
    {error && <p className="dis-error" role="alert">{error}</p>}
    <button className="principal" disabled={!firma || nombre.trim().length < 2 || enviando} onClick={enviar}>{enviando ? 'Enviando…' : 'Firmar el parte'}</button>
  </>;
}
