import { useCallback, useEffect, useRef, useState } from 'react';
import { Phone } from '../components';
import { Icon } from '../icons';
import { useCustomer } from '../context/CustomerContext';
import { ALTURAS, CESPED, ESTADOS, ESTADOS_JARDIN, FALTAS, PASOS, abierto, calcularTiempo, condicionesDe, descuentoDe, llegamosTarde, diaTexto, enMadrid, gastoPorMes, horaTexto, pendienteDeCambio, pideInicio, precioDe, puedeCambiar, puedeCancelar, puedeReclamar, pueblosDe, reservaDe, textoMinutos, zonaDe, VISITA_MIN } from '../lib/jardineria';
import { pedirServicio } from '../lib/servicios-datos';
import { euros } from '../lib/precio';
import { DatosParte, Firmar } from './Firma';
import { Huecos } from './Huecos';
import { useAvisos } from './Avisos';
import { OpcionesCambio } from './CitaEquipo';
import { VerFotos, useFotos } from './FotosServicio';
import { FilasProyecto, PresupuestoCliente } from './ProyectoCliente';

const cuando = (iso) => { const m = enMadrid(iso); return `${diaTexto(m.dia)}, ${horaTexto(m.min)}`; };
const nombreDe = (s) => (s.tipo === 'visita' ? 'Visita a tu jardín' : 'Servicio de jardinería');
const mesTexto = (mes) => { const t = diaTexto(`${mes}-15`, { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
const Ops = ({ valor, opciones, elegir, etiqueta }) => <div className="dis-ops" role="group" aria-label={etiqueta}>{opciones.map(([id, t, sub]) => <button key={id} type="button" className="dis-op" aria-pressed={valor === id} onClick={() => elegir(id)}><span>{t}{sub && <small>{sub}</small>}</span></button>)}</div>;

const Casilla = ({ marcada, cambia, children }) => <label className="jn-casilla"><input type="checkbox" checked={marcada} onChange={(e) => cambia(e.target.checked)}/><span>{children}</span></label>;
const CasillaPronto = (p) => <Casilla {...p}>Quiero que vengáis antes de que pasen los 14 días que tengo para echarme atrás. Si me echo atrás cuando ya habéis salido, pago la reserva. Con el trabajo hecho, ya no puedo.</Casilla>;

function Pedir({ tipo: inicial, datos, hecho, salir }) {
  const ultimo = datos.jardines[0]; const { customer } = useCustomer();
  const [tipo, setTipo] = useState(inicial); const [paso, setPaso] = useState(0); const cuerpo = useRef(null);
  const [j, setJ] = useState(() => ({ cp: customer?.codigo_postal || '', pueblo: '', direccion: '', indicaciones: '', telefono: customer?.telefono || '', m2: '', cesped: '', seto: 0, altura: 'bajo', estado: '', ...(ultimo && { ...ultimo, indicaciones: ultimo.indicaciones || '', m2: String(ultimo.m2) }) }));
  const [dias, setDias] = useState(null); const [inicio, setInicio] = useState(null); const [nota, setNota] = useState(''); const [acepta, setAcepta] = useState(false); const [pronto, setPronto] = useState(false);
  const [ocupado, setOcupado] = useState(false); const [error, setError] = useState('');
  const pon = (c) => { setJ((x) => ({ ...x, ...c })); setError(''); }; const pueblos = pueblosDe(j.cp); const zona = zonaDe(j.cp, j.pueblo);
  useEffect(() => { if (pueblos.length === 1 && j.pueblo !== pueblos[0]) pon({ pueblo: pueblos[0] }); else if (j.pueblo && !pueblos.includes(j.pueblo)) pon({ pueblo: '' }); }, [j.cp]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { cuerpo.current?.scrollTo?.(0, 0); }, [paso]);

  const m2 = Number(j.m2); const jardin = { ...j, m2, seto: Number(j.seto) || 0 }; const medido = m2 >= 1 && m2 <= 20000 && j.cesped && j.estado;
  const t = tipo === 'visita' ? { minutos: VISITA_MIN } : medido ? calcularTiempo(jardin, datos.tarifa.factor) : null; const visita = descuentoDe(tipo, j, datos.visitas); const entero = zona && t?.minutos ? precioDe(tipo, t.minutos, zona.zona, datos.tarifa) : null; const descuento = Math.min(visita?.importe || 0, entero || 0); const precio = entero === null ? null : entero - descuento; const reserva = precio === null ? 0 : reservaDe(zona.zona, datos.tarifa, precio);
  async function aHuecos() { setOcupado(true); setError(''); try { const r = await pedirServicio('huecos', { tipo, jardin }); setDias(r.dias); setInicio(null); setPaso(2); } catch (e) { setError(e.message); } setOcupado(false); }
  async function confirmar() {
    setOcupado(true); setError('');
    try { const r = await pedirServicio('pedir', { tipo, jardin, inicio, precio, nota, condiciones: acepta, inicioExpreso: pronto }); await hecho(r.id); } catch (e) { setError(e.message); setOcupado(false); if (/hueco/.test(e.message)) { try { setDias((await pedirServicio('huecos', { tipo, jardin })).dias); setInicio(null); setPaso(2); } catch { /* se queda en el repaso con el aviso */ } } }
  }
  const falta = pideInicio(inicio || 0) && !pronto;
  const pasos = [
    { titulo: '¿Dónde está el jardín?', listo: zona && j.direccion.trim().length >= 4 && /^[+0-9 ]{9,18}$/.test(j.telefono.trim()), sigue: () => setPaso(1), dentro: <>
      <label className="jn-campo">Código postal<input type="text" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={j.cp} onChange={(e) => pon({ cp: e.target.value.replace(/\D/g, '') })}/></label>
      {j.cp.length === 5 && !pueblos.length && <p className="dis-error" role="status" style={{ marginTop: 12 }}>Todavía no llegamos hasta ahí. Por ahora trabajamos en Pamplona y alrededores.</p>}
      {pueblos.length > 1 && <label className="jn-campo">Pueblo o barrio<select value={j.pueblo} onChange={(e) => pon({ pueblo: e.target.value })}><option value="">Elige uno</option>{pueblos.map((p) => <option key={p}>{p}</option>)}</select></label>}
      {zona?.zona === 'lejos' && <p className="ayuda">A tu zona vamos los jueves, para juntar las citas.</p>}
      <label className="jn-campo">Dirección<input type="text" autoComplete="street-address" maxLength={160} placeholder="Calle, número y puerta" value={j.direccion} onChange={(e) => pon({ direccion: e.target.value })}/></label>
      <label className="jn-campo">Cómo entrar <small>(si hace falta)</small><input type="text" maxLength={300} placeholder="Portón verde, llamar al 2.º" value={j.indicaciones} onChange={(e) => pon({ indicaciones: e.target.value })}/></label>
      <label className="jn-campo">Teléfono<input type="tel" autoComplete="tel" maxLength={18} value={j.telefono} onChange={(e) => pon({ telefono: e.target.value })}/></label></> },
    { titulo: '¿Cómo es?', listo: medido && !t?.visita && precio !== null, sigue: aHuecos, boton: 'Ver días libres', dentro: <>
      <label className="jn-campo">Tamaño en metros cuadrados<input type="text" inputMode="numeric" maxLength={5} placeholder="150" value={j.m2} onChange={(e) => pon({ m2: e.target.value.replace(/\D/g, '') })}/></label><p className="ayuda" style={{ marginTop: 6 }}>Cuenta todo: césped, plantas y suelo. Si no lo sabes, a ojo vale: una plaza de garaje son unos 12 m².</p>
      <h2>¿Cuánto es césped?</h2><Ops etiqueta="Césped" valor={j.cesped} opciones={Object.entries(CESPED).map(([id, [x]]) => [id, x])} elegir={(cesped) => pon({ cesped })}/>
      <h2>¿Cómo está?</h2><Ops etiqueta="Estado" valor={j.estado} opciones={Object.entries(ESTADOS_JARDIN).map(([id, [x, sub]]) => [id, x, sub])} elegir={(estado) => pon({ estado })}/>
      {tipo === 'servicio' && <><h2>¿Hay setos que recortar?</h2><label className="jn-campo">Metros de seto<input type="text" inputMode="numeric" maxLength={4} placeholder="0" value={j.seto || ''} onChange={(e) => pon({ seto: Number(e.target.value.replace(/\D/g, '')) })}/></label>
        {j.seto > 0 && <Ops etiqueta="Altura del seto" valor={j.altura} opciones={Object.entries(ALTURAS).map(([id, [x]]) => [id, x])} elegir={(altura) => pon({ altura })}/>}</>}
      {t?.visita && <div className="jn-aviso" role="status"><p>{t.visita}</p><button type="button" className="suave" onClick={() => setTipo('visita')}>Pedir una visita</button></div>}
      {precio !== null && t?.minutos && <div className="jn-precio" role="status"><b>{euros(precio)}</b><span>{textoMinutos(t.minutos)} de {tipo === 'visita' ? 'visita' : 'trabajo'}. Con IVA y desplazamiento.{descuento > 0 && ` Ya descontados los ${euros(descuento)} de tu visita.`}</span></div>}</> },
    { titulo: '¿Qué día te va bien?', listo: inicio, sigue: () => setPaso(3), dentro: dias && <><p className="ayuda">Reservamos {textoMinutos(t?.minutos || 0)}.</p><Huecos dias={dias} elegido={inicio} elegir={setInicio}/></> },
    { titulo: 'Repasa y confirma', listo: acepta && !falta, sigue: confirmar, boton: ocupado ? 'Enviando…' : 'Confirmar la cita', dentro: inicio && <>
      <dl className="mp-datos jn-datos"><div><dt>Cuándo</dt><dd>{cuando(inicio)}</dd></div><div><dt>Dónde</dt><dd>{j.direccion}, {j.cp} {j.pueblo}</dd></div><div><dt>Qué</dt><dd>{tipo === 'visita' ? 'Visita para verlo y darte presupuesto' : `Mantenimiento de ${m2} m²${jardin.seto ? ` y ${jardin.seto} m de seto` : ''}`}</dd></div><div><dt>Precio</dt><dd><b>{euros(precio)}</b>, con IVA{descuento > 0 && <small>{euros(entero)} menos {euros(descuento)} de tu visita</small>}</dd></div><div><dt>Reserva</dt><dd>{euros(reserva)}{tipo === 'servicio' ? ', dentro del precio' : ''}<small>{tipo === 'visita' ? 'Si luego nos pides el trabajo, te la descontamos' : 'Si sigues adelante, no pagas nada de más'}</small></dd></div></dl>
      <label className="jn-campo">¿Algo que debamos saber?<textarea rows={3} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)}/></label>
      <h2>Condiciones</h2><ul className="jn-lista">{condicionesDe(reserva).map((c) => <li key={c}>{c}</li>)}</ul><h2>Faltas nuestras: no pagas la reserva</h2><ul className="jn-lista">{Object.values(FALTAS).map((c) => <li key={c}>{c}</li>)}</ul>
      <Casilla marcada={acepta} cambia={setAcepta}>Acepto las condiciones y el precio</Casilla>
      {pideInicio(inicio) && <CasillaPronto marcada={pronto} cambia={setPronto}/>}</> },
  ];
  const p = pasos[paso];
  return <div className="dis">
    <div className="dis-cab"><button aria-label="Volver" onClick={() => (paso ? setPaso(paso - 1) : salir())}><Icon.ArrowLeft size={22}/></button><div className="barra"><div style={{ width: `${(paso + 1) / pasos.length * 100}%` }}/></div><small>{paso + 1} de {pasos.length}</small></div>
    <div className="dis-cuerpo" ref={cuerpo}><h1>{p.titulo}</h1>{p.dentro}</div>
    <div className="dis-pie">{error && <p className="dis-error" role="alert">{error}</p>}<button className="principal" disabled={!p.listo || ocupado} onClick={p.sigue}>{ocupado && paso < 3 ? 'Un momento…' : p.boton || 'Seguir'}</button></div>
  </div>;
}

/** Los avisos de la cita en este móvil. Son los mismos de la app: uno por móvil. */
function AvisosCita() {
  const a = useAvisos(); if (!['apagados', 'encendidos', 'instalar'].includes(a.estado)) return null;
  return <div className="jn-nota"><b>Avisos en este móvil</b>{a.estado === 'instalar' ? <p>Para recibirlos en iPhone, pulsa compartir en el navegador y elige «Añadir a pantalla de inicio». Abre Selva desde ahí.</p> : <><p>{a.estado === 'encendidos' ? 'Encendidos. Te decimos cuándo salimos, cuándo llegamos y cuándo firmar.' : 'Te decimos cuándo confirmamos, cuándo salimos y cuándo firmar. También, si alguna de tus plantas te necesita.'}</p><button type="button" className="suave" disabled={a.ocupado} onClick={a.estado === 'encendidos' ? a.apagar : a.encender}>{a.estado === 'encendidos' ? 'Apagarlos' : 'Encender los avisos'}</button></>}{a.fallo && <p className="dis-error" role="alert">{a.fallo}</p>}</div>;
}
/** Una falta nuestra, de la lista cerrada: la oficina la mira y contesta. */
function Reclamar({ s, recargar }) {
  const [abierto_, setAbierto] = useState(false); const [falta, setFalta] = useState(''); const [nota, setNota] = useState(''); const [ocupado, setOcupado] = useState(false); const [error, setError] = useState(''); const r = s.reclamacion;
  if (r) return <div className="jn-aviso" role="status"><p><b>{r.resuelta_el ? (r.favor ? 'Tienes razón: no pagas la reserva.' : 'Hemos revisado lo que nos contaste.') : 'Lo estamos mirando.'}</b> {r.resuelta_el ? r.respuesta : `Nos dijiste: ${FALTAS[r.falta].toLowerCase()}. Te contestamos aquí.`}</p></div>;
  if (!puedeReclamar(s)) return null; if (!abierto_) return <button className="suave" style={{ marginTop: 16 }} onClick={() => setAbierto(true)}>{s.estado === 'firmado' ? 'Algo salió mal' : 'No estoy de acuerdo con el cobro'}</button>;
  return <div style={{ marginTop: 10 }}><h2>¿Qué pasó?</h2><Ops etiqueta="Qué pasó" valor={falta} opciones={Object.entries(FALTAS)} elegir={setFalta}/><label className="jn-campo">Cuéntanoslo<textarea rows={3} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)}/></label>{error && <p className="dis-error" role="alert">{error}</p>}
    <button className="principal" style={{ marginTop: 18 }} disabled={!falta || ocupado} onClick={async () => { setOcupado(true); setError(''); try { await pedirServicio('reclamar', { id: s.id, falta, nota }); await recargar(); } catch (e) { setError(e.message); } setOcupado(false); }}>Enviar</button></div>;
}

const Recorrido = ({ s }) => { const n = PASOS.indexOf(s.estado); return n < 0 ? null : <ol className="jn-pasos">{PASOS.map((p, i) => <li key={p} className={i < n ? 'hecho' : i === n ? 'ahora' : ''} aria-current={i === n ? 'step' : undefined}>{ESTADOS[p]}</li>)}</ol>; };

function Detalle({ s, recargar, volver }) {
  const { customer } = useCustomer(); const [modo, setModo] = useState(''); const [parte, setParte] = useState(null); const [dias, setDias] = useState(null); const [inicio, setInicio] = useState(null); const [pronto, setPronto] = useState(false); const [ocupado, setOcupado] = useState(false); const [error, setError] = useState(''); const [aviso, setAviso] = useState(''); const [decision, setDecision] = useState(''); const { fotos } = useFotos(s, false); const de = (fase) => fotos.filter((f) => f.fase === fase); const decide = s.estado === 'en_casa' && pendienteDeCambio(s);
  useEffect(() => { let vivo = true; if (s.estado === 'firmado') pedirServicio('parte', { id: s.id }).then((r) => { if (vivo) setParte(r); }).catch((e) => { if (vivo) setError(e.message); }); return () => { vivo = false; }; }, [s.id, s.estado]);
  async function hacer(f) { setOcupado(true); setError(''); try { await f(); } catch (e) { setError(e.message); } setOcupado(false); }
  const mover = () => hacer(async () => { setDias((await pedirServicio('huecos', { id: s.id })).dias); setInicio(null); setModo('mover'); });
  const titulo = { solicitado: 'Lo estamos mirando', aceptado: 'Cita confirmada', de_camino: 'Vamos de camino', en_casa: decide ? 'Tu jardín no es como lo describiste' : 'Ya estamos en tu casa', en_marcha: 'Estamos en tu jardín', terminado: 'Firma el parte', firmado: 'Trabajo terminado', rechazado: 'No podemos ir ese día', cancelado: 'Cita cancelada' }[s.estado];
  return <div className="dis">
    <div className="dis-cab"><button aria-label="Volver" onClick={() => (modo ? setModo('') : volver())}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div>
    <div className="dis-cuerpo">
      <h1>{modo === 'mover' ? 'Elige otro día' : titulo}</h1>
      {modo === 'mover' ? <><Huecos dias={dias} elegido={inicio} elegir={setInicio}/>{inicio && pideInicio(inicio) && <CasillaPronto marcada={pronto} cambia={setPronto}/>}
        <button className="principal" style={{ marginTop: 18 }} disabled={!inicio || ocupado || (pideInicio(inicio) && !pronto)} onClick={() => hacer(async () => { await pedirServicio('mover', { id: s.id, inicio, inicioExpreso: pronto }); await recargar(); setModo(''); setAviso('Cambio pedido. Te avisamos en cuanto lo confirmemos.'); })}>Cambiar la cita</button></> : <>
        {s.estado === 'de_camino' && <p className="jn-texto">Hemos salido a las {horaTexto(enMadrid(s.camino_el).min)}. El viaje dura unos {s.viaje} minutos.</p>}
        {s.motivo && <p className="jn-texto">{s.motivo}</p>}{s.estado === 'cancelado' && s.retenido !== null && <p className="jn-texto"><b>{Number(s.retenido) > 0 ? `Se cobra la reserva, ${euros(s.retenido)}.` : 'No se cobra nada.'}</b></p>}{aviso && <p className="jn-texto" role="status">{aviso}</p>}
        {decide && <><p className="jn-texto">{s.cambio.que}. {s.cambio.nota}</p>{s.cambio.motivo && <p className="jn-texto">{s.cambio.motivo}</p>}<VerFotos fotos={de('distinto')}/><h2>¿Qué hacemos?</h2><OpcionesCambio s={s} valor={decision} elegir={setDecision}/><button className="principal" style={{ marginTop: 18 }} disabled={!decision || ocupado} onClick={() => hacer(async () => { await pedirServicio('decidir', { id: s.id, decision }); await recargar(); })}>Confirmar</button></>}
        {abierto(s) && s.estado !== 'terminado' && !decide && <Recorrido s={s}/>}
        {s.estado === 'terminado' && <><VerFotos titulo="Antes" fotos={de('antes')}/><VerFotos titulo="Después" fotos={de('despues')}/><div style={{ height: 18 }}/></>}
        {s.estado === 'terminado' ? <Firmar s={s} nombre={customer?.nombre || ''} firmar={async (f) => { await pedirServicio('firmar', { id: s.id, ...f }); await recargar(); }}/>
          : s.estado === 'firmado' ? parte && <><DatosParte d={parte.documento}/><p className="jn-texto">{parte.documento.conformidad}</p><img className="jn-firmado" src={parte.firma} alt={`Firma de ${parte.documento.firmante}`}/><p className="ayuda" style={{ marginTop: 6 }}>{parte.documento.firmante}, {cuando(parte.documento.firmado_el)}. {parte.documento.parte}</p></>
          : !decide && <dl className="mp-datos jn-datos"><div><dt>Cuándo</dt><dd>{cuando(s.inicio)}</dd></div><div><dt>Dónde</dt><dd>{s.jardin.direccion}, {s.jardin.cp} {s.jardin.pueblo}</dd></div><div><dt>Duración</dt><dd>{textoMinutos(s.minutos)}</dd></div><div><dt>Precio</dt><dd>{s.presupuesto_id ? 'El del presupuesto que aceptaste' : <><b>{euros(s.precio)}</b>, con IVA</>}{Number(s.descuento) > 0 && <small>Ya descontados {euros(s.descuento)} de tu visita</small>}</dd></div>{abierto(s) && Number(s.reserva) > 0 && <div><dt>Reserva</dt><dd>{euros(s.reserva)}<small>{s.reserva_estado === 'pagada' ? 'Pagada' : 'Te decimos cómo pagarla antes de ir'}</small></dd></div>}</dl>}
        <Reclamar s={s} recargar={recargar}/>{['solicitado', 'aceptado', 'de_camino'].includes(s.estado) && <AvisosCita/>}
        {['en_marcha', 'firmado'].includes(s.estado) && <><VerFotos titulo="Antes" fotos={de('antes')}/><VerFotos titulo="Después" fotos={de('despues')}/></>}
        {puedeCancelar(s) && (modo === 'cancelar' ? <div className="jn-aviso"><p>¿Cancelamos la cita del {cuando(s.inicio)}? No se cobra nada.</p><button className="principal" disabled={ocupado} onClick={() => hacer(async () => { await pedirServicio('cancelar', { id: s.id }); await recargar(); setModo(''); })}>Sí, cancelarla</button><button className="suave" onClick={() => setModo('')}>No, dejarla</button></div>
          : <div style={{ marginTop: 16 }}>{llegamosTarde(s) && <p className="jn-texto">Llegamos tarde. Si ya no te va bien, cancela sin coste.</p>}{puedeCambiar(s) && <button className="suave" disabled={ocupado} onClick={mover}>Cambiar día u hora</button>}<button className="suave" onClick={() => setModo('cancelar')}>Cancelar la cita</button></div>)}
        {['solicitado', 'aceptado'].includes(s.estado) && !puedeCancelar(s) && <p className="ayuda">Faltan menos de 24 horas. Si necesitas cambiarla, llámanos.</p>}
      </>}
      {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
    </div>
  </div>;
}

/** Servicio de jardinería del cliente: pedir, seguir la cita, firmar y ver lo hecho y lo gastado. */
export default function Jardineria({ onClose }) {
  const [d, setD] = useState(null); const [error, setError] = useState(''); const [v, setV] = useState({});
  const cargar = useCallback(async () => { try { setD(await pedirServicio('ver')); setError(''); } catch (e) { setError(e.message); } }, []);
  useEffect(() => { cargar(); }, [cargar]);
  // El día de la cita se mira cada medio minuto; y siempre al volver a la app.
  const viva = d?.servicios?.some((s) => ['de_camino', 'en_casa', 'en_marcha'].includes(s.estado) || (s.estado === 'aceptado' && enMadrid(s.inicio).dia === enMadrid(Date.now()).dia));
  useEffect(() => { const ver = () => { if (document.visibilityState === 'visible') cargar(); }; document.addEventListener('visibilitychange', ver); const i = viva && setInterval(ver, 30000); return () => { document.removeEventListener('visibilitychange', ver); clearInterval(i); }; }, [cargar, viva]);

  const q = v.presupuesto && d?.proyectos?.flatMap((p) => p.presupuestos).find((x) => x.id === v.presupuesto); if (q) return <Phone><PresupuestoCliente key={q.id} q={q} recargar={cargar} volver={() => setV({})}/></Phone>;
  const s = v.id && d?.servicios?.find((x) => x.id === v.id);
  if (v.pedir && d) return <Phone><Pedir tipo={v.pedir} datos={d} salir={() => setV({})} hecho={async (id) => { await cargar(); setV({ id }); }}/></Phone>;
  if (s) return <Phone><Detalle key={s.id} s={s} recargar={cargar} volver={() => setV({})}/></Phone>;
  const abiertas = (d?.servicios || []).filter(abierto).sort((a, b) => a.inicio.localeCompare(b.inicio)); const hechas = (d?.servicios || []).filter((x) => !abierto(x)); const meses = gastoPorMes(d?.servicios || []);
  const fila = (x) => <button key={x.id} className="jn-cita" onClick={() => setV({ id: x.id })}><span><b>{nombreDe(x)}</b><small>{cuando(x.inicio)}</small><em className={`e-${x.estado}`}>{ESTADOS[x.estado]}</em></span><span className="p">{x.presupuesto_id ? '' : euros(x.estado === 'firmado' ? x.importe : x.estado === 'cancelado' ? x.retenido || 0 : x.precio)}</span><Icon.Chevron size={16}/></button>;
  return <Phone><div className="dis">
    <div className="dis-cab"><button aria-label="Volver" onClick={onClose}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div>
    <div className="dis-cuerpo">
      <h1>Un jardinero en tu casa</h1>
      {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error} <button className="suave" onClick={cargar}>Probar otra vez</button></p>}
      {!d && !error && <p className="ayuda">Cargando…</p>}
      {d && !d.abierto && <p className="ayuda">{d.servicios?.length ? 'Ahora no cogemos citas nuevas.' : 'Todavía no está abierto.'}</p>}
      {d && (d.abierto || d.servicios?.length > 0) && <>
        <FilasProyecto proyectos={d.proyectos || []} abrir={(id) => setV({ presupuesto: id })} fallo={setError}/>
        {abiertas.length > 0 && <div style={{ marginTop: 16 }}>{abiertas.map(fila)}</div>}
        {d.abierto && <div className="dis-ops" style={{ marginTop: 18 }}>
          <button className="mp-diag" style={{ marginTop: 0 }} onClick={() => setV({ pedir: 'servicio' })}><span>Pedir un servicio<small>Césped, setos, desherbado y limpieza. Ves el precio antes de reservar.</small></span><Icon.Chevron size={18}/></button>
          <button className="mp-diag" style={{ marginTop: 0 }} onClick={() => setV({ pedir: 'visita' })}><span>Pedir una visita<small>Vemos el jardín y te damos presupuesto. Desde {euros(d.tarifa.visita_cerca)}.</small></span><Icon.Chevron size={18}/></button>
        </div>}
        {meses.length > 0 && <><h2>Gasto por mes</h2><div className="dis-lista">{meses.slice(0, 12).map((m) => <div key={m.mes}><span>{mesTexto(m.mes)}<small>{m.servicios} {m.servicios === 1 ? 'servicio' : 'servicios'}</small></span><b>{euros(m.total)}</b></div>)}</div></>}
        {hechas.length > 0 && <><h2>Historial</h2>{hechas.map(fila)}</>}
      </>}
    </div>
  </div></Phone>;
}
