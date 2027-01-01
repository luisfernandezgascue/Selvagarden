import { useCallback, useEffect, useState } from 'react';
import { Phone } from '../components';
import { Icon } from '../icons';
import { diaTexto, enMadrid, textoMinutos } from '../lib/jardineria';
import { pedirServicio } from '../lib/servicios-datos';
import CitaEquipo, { ETIQUETA, hora, quien } from './CitaEquipo';


/** La agenda del equipo: aceptar, salir, empezar, terminar y firmar. */
export default function AgendaJardin({ onClose, onConfig, onProyectos }) {
  const [d, setD] = useState(null); const [error, setError] = useState(''); const [id, setId] = useState(null);
  const cargar = useCallback(async () => { try { setD(await pedirServicio('agenda')); setError(''); } catch (e) { setError(e.message); } }, []);
  useEffect(() => { cargar(); const ver = () => { if (document.visibilityState === 'visible') cargar(); }; document.addEventListener('visibilitychange', ver); const i = setInterval(ver, 60000); return () => { document.removeEventListener('visibilitychange', ver); clearInterval(i); }; }, [cargar]);
  const hacer = async (accion, datos) => { try { await pedirServicio(accion, datos); await cargar(); return true; } catch (e) { setError(e.message); return false; } };
  const s = id && [...(d?.citas || []), ...(d?.revisar || [])].find((x) => x.id === id); if (s) return <Phone><CitaEquipo key={s.id} s={s} admin={d.admin} varios={d.jardineros.length > 1 ? d.jardineros : null} recargar={cargar} volver={() => setId(null)} verProyecto={onProyectos}/></Phone>;
  const fila = (x) => <button key={x.id} className="jn-cita" onClick={() => setId(x.id)}><span><b>{hora(x.inicio)} · {quien(x)}</b><small>{x.tipo === 'visita' ? 'Visita' : 'Servicio'}, {textoMinutos(x.minutos)}. {x.jardin.pueblo}, {x.jardin.m2} m²</small>{d.jardineros.length > 1 && <small>{d.jardineros.find((y) => y.id === x.jardinero_id)?.nombre}</small>}<em className={`e-${x.estado}`}>{ETIQUETA[x.estado]}</em></span><Icon.Chevron size={16}/></button>;
  const por = (x) => enMadrid(x.inicio).dia; const nuevas = d?.citas.filter((x) => x.estado === 'solicitado') || []; const resto = d?.citas.filter((x) => x.estado !== 'solicitado' && (x.estado !== 'firmado' || por(x) === d.hoy)) || []; const dias = [...new Set(resto.map(por))];
  return <Phone><div className="dis">
    <div className="dis-cab"><button aria-label="Volver" onClick={onClose}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div>
    <div className="dis-cuerpo">
      <h1>Agenda de jardinería</h1>{d && !d.abierto && <p className="ayuda">Cerrada: los clientes no pueden reservar. Se abre en «Horarios y jardineros».</p>}
      {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}{!d && !error && <p className="ayuda">Cargando…</p>}
      {d && <>
        {d.revisar?.length > 0 && <><h2>Reservas por revisar</h2>{d.revisar.map(fila)}</>}
        {nuevas.length > 0 && <><h2>Por aceptar</h2>{nuevas.map((x) => <div key={x.id}><p className="ayuda" style={{ margin: '10px 0 6px' }}>{diaTexto(por(x))}</p>{fila(x)}</div>)}</>}
        {dias.map((k) => <div key={k}><h2>{k === d.hoy ? 'Hoy' : diaTexto(k)}</h2>{resto.filter((x) => por(x) === k).map(fila)}</div>)}
        {!d.citas.length && <p className="ayuda" style={{ marginTop: 16 }}>No hay ninguna cita.</p>}
        {d.admin && <>
          {d.desviacion && Math.abs(d.desviacion.factor - 1) >= 0.05 && <div className="jn-aviso"><p>Los últimos {d.desviacion.servicios} servicios han durado un {Math.round(Math.abs(d.desviacion.factor - 1) * 100)} % {d.desviacion.factor > 1 ? 'más' : 'menos'} de lo calculado.</p><button className="suave" onClick={() => hacer('ajustar', { factor: Math.min(2, Math.max(0.5, Math.round(d.factor * d.desviacion.factor * 100) / 100)) })}>Corregir el cálculo</button></div>}
          <button className="jn-cita" style={{ marginTop: 26 }} onClick={() => onProyectos(null)}><span><b>Proyectos</b><small>Presupuestos, facturas, horas, material y rentabilidad</small></span><Icon.Chevron size={16}/></button>
          <button className="jn-cita" onClick={onConfig}><span><b>Horarios y jardineros</b><small>Días, horas, precios, ausencias y quién tiene acceso</small></span><Icon.Chevron size={16}/></button>
        </>}
      </>}
    </div>
  </div></Phone>;
}
