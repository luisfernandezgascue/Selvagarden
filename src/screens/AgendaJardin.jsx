import { useCallback, useEffect, useState } from 'react';
import { Phone } from '../components';
import { Icon } from '../icons';
import { CESPED, ESTADOS_JARDIN, TAREAS, diaTexto, enMadrid, horaTexto, textoMinutos } from '../lib/jardineria';
import { pedirServicio } from '../lib/servicios-datos';
import { euros } from '../lib/precio';
import { Firmar } from './Firma';
import { Huecos } from './Jardineria';

const hora = (iso) => horaTexto(enMadrid(iso).min);
const ETIQUETA = { solicitado: 'Por aceptar', aceptado: 'Aceptada', de_camino: 'De camino', en_marcha: 'En marcha', terminado: 'Falta la firma', firmado: 'Firmada' };
const quien = (s) => s.cliente?.nombre || 'Cliente';

function Terminar({ s, enviar }) {
  const [hecho, setHecho] = useState(s.tipo === 'visita' ? ['Medidas y fotos'] : []); const [resumen, setResumen] = useState(''); const [importe, setImporte] = useState(String(Number(s.precio)).replace('.', ',')); const n = importe.trim() === '' ? NaN : Number(importe.replace(',', '.')); const vale = n >= 0 && n <= Number(s.precio);
  return <><h2>¿Qué se ha hecho?</h2><div className="dis-ops">{TAREAS.map((t) => <button key={t} type="button" className="dis-op varias" aria-pressed={hecho.includes(t)} onClick={() => setHecho((h) => (h.includes(t) ? h.filter((x) => x !== t) : [...h, t]))}>{t}</button>)}</div>
    <label className="jn-campo">Notas para el cliente<textarea rows={4} maxLength={1000} value={resumen} onChange={(e) => setResumen(e.target.value)}/></label>
    <label className="jn-campo">Importe con IVA (€)<input type="text" inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)}/></label>{!vale && <p className="dis-error" role="status" style={{ marginTop: 10 }}>No puede pasar de {euros(s.precio)}, lo que aceptó el cliente.</p>}
    <button className="principal" style={{ marginTop: 18 }} disabled={!hecho.length || !vale} onClick={() => enviar('terminar', { hecho, resumen, importe: n })}>Terminar y pedir la firma</button></>;
}

function Cita({ s, admin, recargar, volver }) {
  const [modo, setModo] = useState(''); const [motivo, setMotivo] = useState(''); const [dias, setDias] = useState(null); const [inicio, setInicio] = useState(null); const [ocupado, setOcupado] = useState(false); const [error, setError] = useState('');
  async function enviar(accion, datos = {}) { setOcupado(true); setError(''); try { await pedirServicio(accion, { id: s.id, equipo: true, ...datos }); await recargar(); setModo(''); if (['rechazar', 'cancelar'].includes(accion)) volver(); } catch (e) { setError(e.message); } setOcupado(false); }
  async function mover() { setOcupado(true); setError(''); try { setDias((await pedirServicio('huecos', { id: s.id })).dias); setInicio(null); setModo('mover'); } catch (e) { setError(e.message); } setOcupado(false); }
  const j = s.jardin; const sitio = `${j.direccion}, ${j.cp} ${j.pueblo}`; const siguiente = { solicitado: admin && ['aceptar', 'Aceptar la cita'], aceptado: ['camino', 'Voy de camino'], de_camino: ['empezar', 'He llegado: empezar'] }[s.estado];
  return <div className="dis">
    <div className="dis-cab"><button aria-label="Volver" onClick={() => (modo ? setModo('') : volver())}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div>
    <div className="dis-cuerpo">
      <h1>{modo === 'mover' ? 'Elige otro día' : modo === 'firma' ? 'Firma del cliente' : quien(s)}</h1>
      {modo === 'mover' ? <><Huecos dias={dias} elegido={inicio} elegir={setInicio}/><button className="principal" style={{ marginTop: 18 }} disabled={!inicio || ocupado} onClick={() => enviar('mover', { inicio })}>Mover y avisar al cliente</button></>
        : modo === 'terminar' ? <Terminar s={s} enviar={enviar}/>
        : modo === 'firma' ? <Firmar s={s} nombre={quien(s)} firmar={async (f) => { await pedirServicio('firmar', { id: s.id, equipo: true, ...f }); await recargar(); setModo(''); }}/>
        : ['rechazar', 'cancelar'].includes(modo) ? <><label className="jn-campo">Qué le decimos al cliente<textarea rows={3} maxLength={300} placeholder="Ese día va a helar. Elige otro en la app, por favor." value={motivo} onChange={(e) => setMotivo(e.target.value)}/></label><button className="principal" style={{ marginTop: 16 }} disabled={ocupado} onClick={() => enviar(modo, { motivo })}>{modo === 'rechazar' ? 'No aceptar la cita' : 'Cancelar la cita'}</button></>
        : <>
          <p className="ayuda">{ETIQUETA[s.estado]} · {diaTexto(enMadrid(s.inicio).dia)}, de {hora(s.inicio)} a {hora(s.fin)}</p>
          <dl className="mp-datos jn-datos" style={{ marginTop: 16 }}>
            <div><dt>Dónde</dt><dd><a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(sitio)}`} target="_blank" rel="noreferrer">{sitio}</a>{j.indicaciones && <small>{j.indicaciones}</small>}<small>Unos {s.viaje} min de viaje</small></dd></div>
            <div><dt>Teléfono</dt><dd><a href={`tel:${j.telefono.replace(/ /g, '')}`}>{j.telefono}</a></dd></div>
            <div><dt>Jardín</dt><dd>{j.m2} m². Césped: {CESPED[j.cesped][0].toLowerCase()}. Estado: {ESTADOS_JARDIN[j.estado][0].toLowerCase()}.{j.seto > 0 && ` ${j.seto} m de seto.`}</dd></div>
            <div><dt>Trabajo</dt><dd>{s.tipo === 'visita' ? 'Visita' : 'Servicio'}, {textoMinutos(s.minutos)}. <b>{euros(s.precio)}</b></dd></div>
            {s.nota && <div><dt>Nos dice</dt><dd>{s.nota}</dd></div>}</dl>
          {s.estado === 'en_marcha' && <><p className="jn-texto">Empezado a las {hora(s.empezado_el)}.</p><button className="principal" onClick={() => setModo('terminar')}>He terminado</button></>}
          {s.estado === 'terminado' && <><p className="jn-texto">El cliente ya tiene el aviso para firmar en su móvil.</p><button className="principal" onClick={() => setModo('firma')}>Que firme en este móvil</button></>}
          {siguiente && <button className="principal" style={{ marginTop: 18 }} disabled={ocupado} onClick={() => enviar(siguiente[0])}>{siguiente[1]}</button>}
          {['solicitado', 'aceptado'].includes(s.estado) && <button className="suave" disabled={ocupado} onClick={mover}>Mover a otro día</button>}
          {s.estado === 'solicitado' && admin && <button className="suave" onClick={() => setModo('rechazar')}>No aceptar</button>}
          {['aceptado', 'de_camino'].includes(s.estado) && <button className="suave" onClick={() => setModo('cancelar')}>Cancelar la cita</button>}
        </>}
      {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
    </div>
  </div>;
}

/** La agenda del equipo: aceptar, salir, empezar, terminar y firmar. */
export default function AgendaJardin({ onClose }) {
  const [d, setD] = useState(null); const [error, setError] = useState(''); const [id, setId] = useState(null); const [dia, setDia] = useState(''); const [motivo, setMotivo] = useState(''); const [todos, setTodos] = useState(false);
  const cargar = useCallback(async () => { try { setD(await pedirServicio('agenda')); setError(''); } catch (e) { setError(e.message); } }, []);
  useEffect(() => { cargar(); const ver = () => { if (document.visibilityState === 'visible') cargar(); }; document.addEventListener('visibilitychange', ver); const i = setInterval(ver, 60000); return () => { document.removeEventListener('visibilitychange', ver); clearInterval(i); }; }, [cargar]);
  const hacer = async (accion, datos) => { try { await pedirServicio(accion, datos); await cargar(); return true; } catch (e) { setError(e.message); return false; } };
  const s = id && d?.citas.find((x) => x.id === id); if (s) return <Phone><Cita key={s.id} s={s} admin={d.admin} recargar={cargar} volver={() => setId(null)}/></Phone>;
  const fila = (x) => <button key={x.id} className="jn-cita" onClick={() => setId(x.id)}><span><b>{hora(x.inicio)} · {quien(x)}</b><small>{x.tipo === 'visita' ? 'Visita' : 'Servicio'}, {textoMinutos(x.minutos)}. {x.jardin.pueblo}, {x.jardin.m2} m²</small><em className={`e-${x.estado}`}>{ETIQUETA[x.estado]}</em></span><Icon.Chevron size={16}/></button>;
  const por = (x) => enMadrid(x.inicio).dia; const nuevas = d?.citas.filter((x) => x.estado === 'solicitado') || []; const resto = d?.citas.filter((x) => x.estado !== 'solicitado' && (x.estado !== 'firmado' || por(x) === d.hoy)) || []; const dias = [...new Set(resto.map(por))];
  return <Phone><div className="dis">
    <div className="dis-cab"><button aria-label="Volver" onClick={onClose}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div>
    <div className="dis-cuerpo">
      <h1>Agenda de jardinería</h1>{d && !d.abierto && <p className="ayuda">En pruebas: los clientes todavía no lo ven.</p>}
      {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}{!d && !error && <p className="ayuda">Cargando…</p>}
      {d && <>
        {nuevas.length > 0 && <><h2>Por aceptar</h2>{nuevas.map((x) => <div key={x.id}><p className="ayuda" style={{ margin: '10px 0 6px' }}>{diaTexto(por(x))}</p>{fila(x)}</div>)}</>}
        {dias.map((k) => <div key={k}><h2>{k === d.hoy ? 'Hoy' : diaTexto(k)}</h2>{resto.filter((x) => por(x) === k).map(fila)}</div>)}
        {!d.citas.length && <p className="ayuda" style={{ marginTop: 16 }}>No hay ninguna cita.</p>}
        {d.admin && <>
          {d.desviacion && Math.abs(d.desviacion.factor - 1) >= 0.05 && <div className="jn-aviso"><p>Los últimos {d.desviacion.servicios} servicios han durado un {Math.round(Math.abs(d.desviacion.factor - 1) * 100)} % {d.desviacion.factor > 1 ? 'más' : 'menos'} de lo calculado.</p><button className="suave" onClick={() => hacer('ajustar', { factor: Math.min(2, Math.max(0.5, Math.round(d.factor * d.desviacion.factor * 100) / 100)) })}>Corregir el cálculo</button></div>}
          <h2>Días sin servicio</h2>
          {d.cerrados.length > 0 && <div className="dis-lista">{(todos ? d.cerrados : d.cerrados.slice(0, 3)).map((c) => <div key={c.dia}><span>{diaTexto(c.dia)}<small>{c.motivo || 'Cerrado'}</small></span><button className="jn-quitar" aria-label={`Volver a abrir el ${diaTexto(c.dia)}`} onClick={() => hacer('abrir_dia', { dia: c.dia })}>Abrir</button></div>)}</div>}
          {!todos && d.cerrados.length > 3 && <button className="suave" onClick={() => setTodos(true)}>Ver los {d.cerrados.length}</button>}
          <form onSubmit={async (e) => { e.preventDefault(); if (await hacer('cerrar_dia', { dia, motivo })) { setDia(''); setMotivo(''); } }}><label className="jn-campo">Cerrar un día<input type="date" required min={d.hoy} value={dia} onChange={(e) => setDia(e.target.value)}/></label><label className="jn-campo">Por qué<input type="text" maxLength={80} placeholder="Vacaciones" value={motivo} onChange={(e) => setMotivo(e.target.value)}/></label><button type="submit" className="suave" disabled={!dia}>Cerrar ese día</button></form>
        </>}
      </>}
    </div>
  </div></Phone>;
}
