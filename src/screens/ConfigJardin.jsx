import { useCallback, useEffect, useState } from 'react';
import { Phone } from '../components';
import { Icon } from '../icons';
import { diaTexto, horaTexto } from '../lib/jardineria';
import { pedirServicio } from '../lib/servicios-datos';

const DIAS = [[1, 'L', 'lunes'], [2, 'M', 'martes'], [3, 'X', 'miércoles'], [4, 'J', 'jueves'], [5, 'V', 'viernes'], [6, 'S', 'sábado'], [7, 'D', 'domingo']];
const MEDIAS = Array.from({ length: 33 }, (_, i) => 360 + i * 30); // de 6:00 a 22:00
const Dias = ({ etiqueta, valor, cambia }) => <div className="cj-dias" role="group" aria-label={etiqueta}>{DIAS.map(([n, c, t]) => <button key={n} type="button" aria-label={t} aria-pressed={valor.includes(n)} onClick={() => cambia(valor.includes(n) ? valor.filter((x) => x !== n) : [...valor, n].sort())}>{c}</button>)}</div>;
const Hora = ({ etiqueta, valor, cambia }) => <label className="jn-campo">{etiqueta}<select value={valor} onChange={(e) => cambia(Number(e.target.value))}>{[...new Set([...MEDIAS, valor])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{horaTexto(m)}</option>)}</select></label>;
const Numero = ({ etiqueta, valor, cambia, pie }) => <label className="jn-campo">{etiqueta}<input type="text" inputMode="decimal" value={String(valor).replace('.', ',')} onChange={(e) => cambia(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}/>{pie && <small>{pie}</small>}</label>;
const resumenDias = (d) => d.map((n) => DIAS[n - 1][1]).join(' ');

function General({ d, guardado }) {
  const [x, setX] = useState(() => { const a = { ...d.ajustes }; for (const k of ['hora', 'salida_cerca', 'salida_lejos', 'visita_cerca', 'visita_lejos']) a[k] = Number(a[k]); return a; }); const pon = (k) => (v) => setX((a) => ({ ...a, [k]: v })); const [ocupado, setOcupado] = useState(false); const [error, setError] = useState('');
  async function guardar() { setOcupado(true); setError(''); try { await pedirServicio('config_guardar', { ajustes: x }); await guardado('Guardado.'); } catch (e) { setError(e.message); setOcupado(false); } }
  return <><h2>Días</h2><Dias etiqueta="Días de servicio" valor={x.dias} cambia={pon('dias')}/><p className="ayuda">Días para ir a más de 15 km:</p><Dias etiqueta="Días de la zona lejana" valor={x.dias_lejos} cambia={pon('dias_lejos')}/>
    <h2>Horario</h2><div className="cj-dos"><Hora etiqueta="Empieza" valor={x.abre} cambia={pon('abre')}/><Hora etiqueta="Acaba" valor={x.cierra} cambia={pon('cierra')}/><Hora etiqueta="Comida, desde" valor={x.comida_ini} cambia={pon('comida_ini')}/><Hora etiqueta="Comida, hasta" valor={x.comida_fin} cambia={pon('comida_fin')}/></div>
    <h2>Reservas</h2><div className="cj-dos"><Numero etiqueta="Antelación (horas)" valor={x.antelacion_h} cambia={pon('antelacion_h')}/><Numero etiqueta="Hasta cuántos días" valor={x.dias_vista} cambia={pon('dias_vista')}/></div>
    <h2>Precios, con IVA</h2><Numero etiqueta="Hora de trabajo (€)" valor={x.hora} cambia={pon('hora')}/><div className="cj-dos"><Numero etiqueta="Viaje, hasta 15 km" valor={x.salida_cerca} cambia={pon('salida_cerca')}/><Numero etiqueta="Viaje, más lejos" valor={x.salida_lejos} cambia={pon('salida_lejos')}/><Numero etiqueta="Visita y reserva, hasta 15 km" valor={x.visita_cerca} cambia={pon('visita_cerca')}/><Numero etiqueta="Visita y reserva, más lejos" valor={x.visita_lejos} cambia={pon('visita_lejos')}/></div>
    <p className="ayuda">Los cambios valen para las reservas nuevas. Las que ya están no se tocan.</p>{error && <p className="dis-error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
    <button className="principal" style={{ marginTop: 18 }} disabled={ocupado} onClick={guardar}>Guardar</button></>;
}

function Jardinero({ j, d, guardado, recargar }) {
  const a = d.ajustes; const [x, setX] = useState({ id: j?.id, nombre: j?.nombre || '', email: j?.email || '', activo: j?.activo ?? true, coste_hora: j?.coste_hora ?? '', propio: Boolean(j?.dias), dias: j?.dias || a.dias, abre: j?.abre ?? a.abre, cierra: j?.cierra ?? a.cierra }); const pon = (k) => (v) => setX((y) => ({ ...y, [k]: v }));
  const [fuera, setFuera] = useState({ desde: '', hasta: '', motivo: '' }); const [ocupado, setOcupado] = useState(false); const [error, setError] = useState(''); const [aviso, setAviso] = useState('');
  const avisar = (n, t) => (n ? `${t} Tiene ${n} ${n === 1 ? 'cita pendiente' : 'citas pendientes'} en ese tiempo: pásalas a otro jardinero o muévelas en la agenda.` : t);
  async function hacer(f) { setOcupado(true); setError(''); setAviso(''); try { await f(); } catch (e) { setError(e.message); } setOcupado(false); }
  const Marca = ({ k, children }) => <button type="button" className="dis-fila" role="switch" aria-checked={x[k]} onClick={() => pon(k)(!x[k])}>{children}<i className="dis-interruptor" aria-hidden="true"/></button>;
  return <><label className="jn-campo">Nombre<input type="text" maxLength={60} value={x.nombre} onChange={(e) => pon('nombre')(e.target.value)}/></label>
    <label className="jn-campo">Correo con el que entra en la app<input type="email" autoCapitalize="none" autoComplete="off" maxLength={120} value={x.email} onChange={(e) => pon('email')(e.target.value)}/></label>
    <p className="ayuda" style={{ marginTop: 6 }}>{j?.conCuenta ? 'Su cuenta está enlazada: al entrar ve su jornada.' : 'Cuando entre en la app con ese correo, verá su jornada. Mejor con «Continuar con Google».'}</p>
    <Numero etiqueta="Lo que nos cuesta la hora, sin IVA (€)" valor={x.coste_hora ?? ''} cambia={pon('coste_hora')} pie="Para la rentabilidad. Solo lo ven los administradores."/>
    <Marca k="activo"><span>Disponible<small>Si lo apagas, no recibe citas y pierde el acceso a la agenda</small></span></Marca>
    <Marca k="propio"><span>Horario propio<small>{x.propio ? 'Solo para este jardinero' : `El general: ${resumenDias(a.dias)}, de ${horaTexto(a.abre)} a ${horaTexto(a.cierra)}`}</small></span></Marca>
    {x.propio && <><div style={{ height: 12 }}/><Dias etiqueta="Sus días" valor={x.dias} cambia={pon('dias')}/><div className="cj-dos"><Hora etiqueta="Empieza" valor={x.abre} cambia={pon('abre')}/><Hora etiqueta="Acaba" valor={x.cierra} cambia={pon('cierra')}/></div></>}
    <button className="principal" style={{ marginTop: 20 }} disabled={!x.nombre.trim() || ocupado} onClick={() => hacer(async () => { const r = await pedirServicio('jardinero_guardar', { jardinero: x }); await guardado(avisar(r.afectadas, `${x.nombre}: guardado.`)); })}>Guardar</button>
    {j && <><h2>Ausencias</h2>{j.ausencias.length > 0 && <div className="dis-lista">{j.ausencias.map((f) => <div key={f.id}><span>{f.desde === f.hasta ? diaTexto(f.desde) : `Del ${diaTexto(f.desde, { day: 'numeric', month: 'long' })} al ${diaTexto(f.hasta, { day: 'numeric', month: 'long' })}`}<small>{f.motivo || 'Ausente'}</small></span><button className="jn-quitar" aria-label={`Quitar la ausencia del ${diaTexto(f.desde)}`} disabled={ocupado} onClick={() => hacer(async () => { await pedirServicio('ausencia_quitar', { ausencia: f.id }); await recargar(); })}>Quitar</button></div>)}</div>}
      <form onSubmit={(e) => { e.preventDefault(); hacer(async () => { const r = await pedirServicio('ausencia_poner', { jardinero: j.id, ...fuera, hasta: fuera.hasta || fuera.desde }); setFuera({ desde: '', hasta: '', motivo: '' }); await recargar(); setAviso(avisar(r.afectadas, 'Apuntada.')); }); }}><div className="cj-dos"><label className="jn-campo">Desde<input type="date" required min={d.hoy} value={fuera.desde} onChange={(e) => setFuera({ ...fuera, desde: e.target.value })}/></label><label className="jn-campo">Hasta<input type="date" min={fuera.desde || d.hoy} value={fuera.hasta} onChange={(e) => setFuera({ ...fuera, hasta: e.target.value })}/></label></div><label className="jn-campo">Por qué<input type="text" maxLength={80} placeholder="Vacaciones" value={fuera.motivo} onChange={(e) => setFuera({ ...fuera, motivo: e.target.value })}/></label><button type="submit" className="suave" disabled={!fuera.desde || ocupado}>Apuntar la ausencia</button></form></>}
    {aviso && <p className="jn-texto" role="status">{aviso}</p>}{error && <p className="dis-error" role="alert" style={{ marginTop: 12 }}>{error}</p>}</>;
}

/** Solo administradores: horarios, precios, jardineros y días cerrados del servicio de jardinería. */
export default function ConfigJardin({ onClose }) {
  const [d, setD] = useState(null); const [error, setError] = useState(''); const [v, setV] = useState(null); const [aviso, setAviso] = useState(''); const [dia, setDia] = useState(''); const [motivo, setMotivo] = useState('');
  const cargar = useCallback(async () => { try { setD(await pedirServicio('config')); setError(''); } catch (e) { setError(e.message); } }, []); useEffect(() => { cargar(); }, [cargar]);
  const hacer = async (accion, datos) => { try { await pedirServicio(accion, datos); await cargar(); return true; } catch (e) { setError(e.message); return false; } }; const guardado = async (t) => { await cargar(); setAviso(t); setV(null); };
  const j = v?.jardinero && d?.jardineros.find((x) => x.id === v.jardinero); const titulo = v?.general ? 'Horario y precios' : v ? j?.nombre || 'Nuevo jardinero' : 'Horarios y jardineros'; const a = d?.ajustes;
  return <Phone><div className="dis">
    <div className="dis-cab"><button aria-label="Volver" onClick={() => (v ? setV(null) : onClose())}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div>
    <div className="dis-cuerpo" key={JSON.stringify(v)}><h1>{titulo}</h1>
      {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}{!d && !error && <p className="ayuda">Cargando…</p>}
      {d && (v?.general ? <General d={d} guardado={guardado}/> : v ? <Jardinero j={j} d={d} guardado={guardado} recargar={cargar}/> : <>
        {aviso && <p className="jn-texto" role="status">{aviso}</p>}
        <button type="button" className="dis-fila" style={{ marginTop: 14 }} role="switch" aria-checked={a.abierto} onClick={() => hacer('abrir', { abierto: !a.abierto })}><span>Abierto a los clientes<small>{a.abierto ? 'Pueden pedir citas. Cada una la aceptas tú' : 'Nadie puede pedir citas nuevas'}</small></span><i className="dis-interruptor" aria-hidden="true"/></button>
        <h2>Jardineros</h2>{d.jardineros.map((x) => <button key={x.id} className="jn-cita" onClick={() => { setAviso(''); setV({ jardinero: x.id }); }}><span><b>{x.nombre}</b><small>{x.dias ? `${resumenDias(x.dias)}, de ${horaTexto(x.abre)} a ${horaTexto(x.cierra)}` : 'Horario general'}{x.ausencias.length > 0 && `. Fuera desde el ${diaTexto(x.ausencias[0].desde, { day: 'numeric', month: 'long' })}`}</small><em className={x.activo ? '' : 'e-cancelado'}>{!x.activo ? 'No disponible' : x.conCuenta ? 'Con acceso' : 'Sin cuenta todavía'}</em></span><Icon.Chevron size={16}/></button>)}
        <button className="suave" onClick={() => { setAviso(''); setV({ nuevo: true }); }}>Añadir un jardinero</button>
        <h2>Horario y precios</h2><button className="jn-cita" onClick={() => { setAviso(''); setV({ general: true }); }}><span><b>{resumenDias(a.dias)}, de {horaTexto(a.abre)} a {horaTexto(a.cierra)}</b><small>Con {a.antelacion_h} h de antelación. {Number(a.hora).toLocaleString('es-ES')} € la hora.</small></span><Icon.Chevron size={16}/></button>
        <h2>Días sin servicio</h2>{d.cerrados.length > 0 && <div className="dis-lista">{d.cerrados.map((c) => <div key={c.dia}><span>{diaTexto(c.dia)}<small>{c.motivo || 'Cerrado'}</small></span><button className="jn-quitar" aria-label={`Abrir el ${diaTexto(c.dia)}`} onClick={() => hacer('abrir_dia', { dia: c.dia })}>Abrir</button></div>)}</div>}
        <form onSubmit={async (e) => { e.preventDefault(); if (await hacer('cerrar_dia', { dia, motivo })) { setDia(''); setMotivo(''); } }}><label className="jn-campo">Cerrar un día para todos<input type="date" required min={d.hoy} value={dia} onChange={(e) => setDia(e.target.value)}/></label><label className="jn-campo">Por qué<input type="text" maxLength={80} value={motivo} onChange={(e) => setMotivo(e.target.value)}/></label><button type="submit" className="suave" disabled={!dia}>Cerrar ese día</button></form></>)}
    </div>
  </div></Phone>;
}
