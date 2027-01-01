import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { ALTURAS, CAUSAS, CESPED, DIFERENCIAS, ESPERA_MIN, ESTADOS_JARDIN, FALTAS, TAREAS, cobroDe, diaTexto, dineroPendiente, esperaCumplida, enMadrid, horaTexto, pendienteDeCambio, textoMinutos } from '../lib/jardineria';
import { pedirServicio } from '../lib/servicios-datos';
import { euros } from '../lib/precio';
import { Firmar, Lienzo } from './Firma';
import { HacerFotos, VerFotos, useFotos } from './FotosServicio';
import { Huecos } from './Huecos';

export const hora = (iso) => horaTexto(enMadrid(iso).min);
export const ETIQUETA = { solicitado: 'Por aceptar', aceptado: 'Aceptada', de_camino: 'De camino', en_casa: 'En su casa', en_marcha: 'Trabajando', terminado: 'Falta la firma', firmado: 'Firmada', cancelado: 'Cancelada' };
export const quien = (s) => s.cliente?.nombre || 'Cliente';
const Elige = ({ etiqueta, valor, opciones, cambia }) => <label className="jn-campo">{etiqueta}<select value={valor} onChange={(e) => cambia(e.target.value)}>{opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;

/** Sin cobertura o sin cámara se puede seguir, pero diciendo por qué. */
function SinFotos({ seguir, ocupado }) {
  const [abierto, setAbierto] = useState(false); const [motivo, setMotivo] = useState('');
  if (!abierto) return <button type="button" className="suave" onClick={() => setAbierto(true)}>No puedo hacer fotos</button>;
  return <div className="jn-aviso"><label className="jn-campo" style={{ marginTop: 0 }}>¿Por qué?<input type="text" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)}/></label><button type="button" className="suave" disabled={motivo.trim().length < 5 || ocupado} onClick={() => seguir(motivo.trim())}>Seguir sin fotos</button></div>;
}

function Distinto({ s, f, enviar, ocupado }) {
  const j = s.jardin; const [que, setQue] = useState(''); const [nota, setNota] = useState(''); const [m2, setM2] = useState(String(j.m2)); const [cesped, setCesped] = useState(j.cesped); const [estado, setEstado] = useState(j.estado); const [seto, setSeto] = useState(String(j.seto || '')); const [altura, setAltura] = useState(j.altura);
  const num = (v, pon) => (e) => pon(e.target.value.replace(/\D/g, '')); const hay = f.fotos.some((x) => x.fase === 'distinto');
  return <><p className="ayuda">Haz fotos y pon cómo es de verdad. La app calcula el precio nuevo y el cliente decide.</p>
    <HacerFotos s={s} fase="distinto" fotos={f.fotos} cargar={f.cargar}/>
    <h2>¿Qué es distinto?</h2><div className="dis-ops">{DIFERENCIAS.map((x) => <button key={x} type="button" className="dis-op" aria-pressed={que === x} onClick={() => setQue(x)}>{x}</button>)}</div>
    <h2>Cómo es de verdad</h2>
    <label className="jn-campo">Metros cuadrados<input type="text" inputMode="numeric" maxLength={5} value={m2} onChange={num(m2, setM2)}/></label>
    <Elige etiqueta="Césped" valor={cesped} cambia={setCesped} opciones={Object.entries(CESPED).map(([k, [t]]) => [k, t])}/>
    <Elige etiqueta="Estado" valor={estado} cambia={setEstado} opciones={Object.entries(ESTADOS_JARDIN).map(([k, [t]]) => [k, t])}/>
    <label className="jn-campo">Metros de seto<input type="text" inputMode="numeric" maxLength={4} placeholder="0" value={seto} onChange={num(seto, setSeto)}/></label>
    {Number(seto) > 0 && <Elige etiqueta="Altura del seto" valor={altura} cambia={setAltura} opciones={Object.entries(ALTURAS).map(([k, [t]]) => [k, t])}/>}
    <label className="jn-campo">Explícaselo al cliente<textarea rows={3} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)}/></label>
    <button className="principal" style={{ marginTop: 18 }} disabled={!que || !hay || !Number(m2) || ocupado} onClick={() => enviar('distinto', { que, nota, jardin: { m2: Number(m2), cesped, estado, seto: Number(seto) || 0, altura } })}>Enviar al cliente</button>{!hay && <p className="ayuda">Falta al menos una foto.</p>}</>;
}

/** El cliente decide en el móvil del jardinero, y firma. */
function DecidirAqui({ s, enviar, ocupado }) {
  const c = s.cambio; const [decision, setDecision] = useState(''); const [firma, setFirma] = useState(null); const [nombre, setNombre] = useState(quien(s));
  return <><p className="jn-texto">{c.que}. {c.nota}</p><OpcionesCambio s={s} valor={decision} elegir={setDecision}/>
    <label className="jn-campo">Nombre de quien firma<input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)}/></label><Lienzo cambia={setFirma}/>
    <button className="principal" disabled={!decision || !firma || nombre.trim().length < 2 || ocupado} onClick={() => enviar('decidir', { decision, firma, nombre: nombre.trim() })}>Confirmar</button></>;
}
export function OpcionesCambio({ s, valor, elegir }) {
  const c = s.cambio; const o = [c.precio !== null && ['acepta', `Hacerlo todo por ${euros(c.precio)}`, `${textoMinutos(c.minutos)} de trabajo, con IVA`], ['reservado', `Solo lo reservado, por ${euros(s.precio)}`, `Lo que dé tiempo en ${textoMinutos(s.minutos)}`], ['no', 'No seguir', cobroDe(s, 'cliente') > 0 ? `Se cobra la reserva, ${euros(s.reserva)}: el viaje y el tiempo` : 'Se cancela sin coste']].filter(Boolean);
  return <div className="dis-ops" role="group" aria-label="Qué hacemos">{o.map(([v, t, sub]) => <button key={v} type="button" className="dis-op" aria-pressed={valor === v} onClick={() => elegir(v)}><span>{t}<small>{sub}</small></span></button>)}</div>;
}

function Terminar({ s, f, enviar, ocupado }) {
  const visita = s.tipo === 'visita'; const [hecho, setHecho] = useState(visita ? ['Medidas y fotos'] : []); const [resumen, setResumen] = useState(''); const [importe, setImporte] = useState(String(Number(s.precio)).replace('.', ',')); const n = importe.trim() === '' ? NaN : Number(importe.replace(',', '.')); const vale = n >= 0 && n <= Number(s.precio);
  const hay = visita || f.fotos.some((x) => x.fase === 'despues'); const listo = hecho.length && vale; const acabar = (sinFotos) => enviar('terminar', { hecho, resumen, importe: n, sinFotos });
  return <><h2>Fotos de cómo ha quedado</h2><HacerFotos s={s} fase="despues" fotos={f.fotos} cargar={f.cargar}/>
    <h2>¿Qué se ha hecho?</h2><div className="dis-ops">{TAREAS.map((t) => <button key={t} type="button" className="dis-op varias" aria-pressed={hecho.includes(t)} onClick={() => setHecho((h) => (h.includes(t) ? h.filter((x) => x !== t) : [...h, t]))}>{t}</button>)}</div>
    <label className="jn-campo">Notas para el cliente<textarea rows={4} maxLength={1000} value={resumen} onChange={(e) => setResumen(e.target.value)}/></label>
    {!s.presupuesto_id && <><label className="jn-campo">Importe con IVA (€)<input type="text" inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)}/></label>{!vale && <p className="dis-error" role="status" style={{ marginTop: 10 }}>No puede pasar de {euros(s.precio)}, lo que aceptó el cliente.</p>}</>}
    <button className="principal" style={{ marginTop: 18 }} disabled={!listo || !hay || ocupado} onClick={() => acabar()}>Terminar y pedir la firma</button>{!hay && <><p className="ayuda">Falta al menos una foto de cómo ha quedado.</p>{listo && <SinFotos seguir={acabar} ocupado={ocupado}/>}</>}</>;
}

/** Lo gastado en la cita. El coste lo pone después la oficina. */
function Material({ s }) {
  const [m, setM] = useState([]); const [texto, setTexto] = useState(''); const [cantidad, setCantidad] = useState('1'); const [error, setError] = useState(''); const [ocupado, setOcupado] = useState(false);
  const pide = async (d) => { setOcupado(true); setError(''); try { setM((await pedirServicio('material', { id: s.id, equipo: true, ...d })).material); setOcupado(false); return true; } catch (e) { setError(e.message); setOcupado(false); return false; } };
  useEffect(() => { pide({}); }, [s.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <><h2>Material gastado</h2>{m.length > 0 && <div className="dis-lista">{m.map((x) => <div key={x.id}><span>{x.texto}<small>{String(Number(x.cantidad)).replace('.', ',')}</small></span><button className="jn-quitar" aria-label={`Quitar ${x.texto}`} disabled={ocupado} onClick={() => pide({ quitar: x.id })}>Quitar</button></div>)}</div>}
    <div className="py-linea"><label className="jn-campo">Qué<input type="text" maxLength={160} placeholder="Saco de sustrato de 50 l" value={texto} onChange={(e) => setTexto(e.target.value)}/></label><label className="jn-campo">Cantidad<input type="text" inputMode="decimal" value={cantidad} onChange={(e) => setCantidad(e.target.value)}/></label></div>{error && <p className="dis-error" role="alert">{error}</p>}
    <button type="button" className="suave" disabled={!texto.trim() || ocupado} onClick={async () => { if (await pide({ texto, cantidad: cantidad.replace(',', '.') })) { setTexto(''); setCantidad('1'); } }}>Apuntar material</button></>;
}

function NotaSitio({ s, enviar, ocupado }) {
  const actual = s.sitio?.nota_equipo || ''; const [abierta, setAbierta] = useState(false); const [nota, setNota] = useState(actual);
  return <div className="jn-nota"><b>Notas del equipo sobre este jardín</b>{!abierta ? <><p>{actual || 'Nada apuntado. Aquí va lo que conviene saber la próxima vez: la llave de paso, dónde aparcar, el perro.'}</p><button type="button" className="suave" onClick={() => { setNota(actual); setAbierta(true); }}>{actual ? 'Cambiar la nota' : 'Apuntar algo'}</button></>
    : <><textarea aria-label="Notas del equipo" rows={3} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)}/><button type="button" className="suave" disabled={ocupado} onClick={async () => { if (await enviar('nota_sitio', { nota })) setAbierta(false); }}>Guardar la nota</button></>}</div>;
}

/** Por qué se cancela. De eso depende que se cobre la reserva, y lo decide la regla, no quien cancela. */
function Cancelar({ s, enviar, ocupado }) {
  const [causa, setCausa] = useState(''); const [motivo, setMotivo] = useState(''); const espera = causa === 'ausente' && !esperaCumplida(s); const causas = Object.entries(CAUSAS).filter(([k]) => k !== 'ausente' || s.estado === 'en_casa');
  return <><div className="dis-ops" role="group" aria-label="Por qué se cancela" style={{ marginTop: 14 }}>{causas.map(([k, [t]]) => <button key={k} type="button" className="dis-op" aria-pressed={causa === k} onClick={() => setCausa(k)}>{t}</button>)}</div>
    {espera && <p className="dis-aviso">Espera {ESPERA_MIN} minutos desde que has llegado, a las {hora(s.llegado_el)}, y llámale.</p>}
    {causa && !espera && <p className="jn-texto"><b>{cobroDe(s, causa) > 0 ? `Se cobra la reserva, ${euros(s.reserva)}.` : 'No se cobra nada.'}</b></p>}
    <label className="jn-campo">Qué le decimos al cliente<textarea rows={3} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)}/></label>
    <button className="principal" style={{ marginTop: 18 }} disabled={!causa || espera || ocupado} onClick={() => enviar('cancelar', { causa, motivo })}>Cancelar la cita</button></>;
}
/** Solo administradores: la reserva se cobra y se devuelve a mano, y aquí se apunta; y se contestan las reclamaciones. */
function Dinero({ s, enviar, ocupado }) {
  const [respuesta, setRespuesta] = useState(''); const falta = dineroPendiente(s); const r = s.reclamacion; const abierta = r && !r.resuelta_el;
  return <>{abierta && <div className="jn-aviso"><p><b>Reclama:</b> {FALTAS[r.falta].toLowerCase()}.</p>{r.nota && <p style={{ marginTop: 6 }}>{r.nota}</p>}<p className="ayuda">Hora acordada, {hora(s.inicio)}. {s.llegado_el ? `Llegada, ${hora(s.llegado_el)}.` : 'Sin llegada apuntada.'}</p><label className="jn-campo">Qué le contestamos<textarea rows={3} maxLength={500} value={respuesta} onChange={(e) => setRespuesta(e.target.value)}/></label><button className="principal" disabled={respuesta.trim().length < 5 || ocupado} onClick={() => enviar('resolver', { favor: true, respuesta })}>Tiene razón: no se cobra</button><button className="suave" disabled={respuesta.trim().length < 5 || ocupado} onClick={() => enviar('resolver', { favor: false, respuesta })}>Mantener el cobro</button></div>}
    {falta && <div className="jn-aviso"><p><b>{falta.que === 'cobrar' ? `Falta cobrarle ${euros(falta.importe)}.` : `Hay que devolverle ${euros(falta.importe)}.`}</b> La app todavía no mueve dinero: hazlo tú y apúntalo.</p><button className="suave" disabled={ocupado} onClick={() => enviar('reserva', { estado: falta.que === 'cobrar' ? 'pagada' : 'devuelta' })}>Ya está {falta.que === 'cobrar' ? 'cobrado' : 'devuelto'}</button></div>}
    {['solicitado', 'aceptado'].includes(s.estado) && Number(s.reserva) > 0 && <div className="jn-nota"><b>Reserva: {euros(s.reserva)}</b><p>{s.reserva_estado === 'pagada' ? 'Pagada.' : 'Sin pagar. La app todavía no cobra: mándale el enlace de pago antes de ir.'}</p><button type="button" className="suave" disabled={ocupado} onClick={() => enviar('reserva', { estado: s.reserva_estado === 'pagada' ? 'pendiente' : 'pagada' })}>{s.reserva_estado === 'pagada' ? 'No está pagada' : 'Ya la ha pagado'}</button></div>}</>;
}

const TITULO = { mover: 'Elige otro día', firma: 'Firma del cliente', distinto: 'No es como en la solicitud', decidir: '¿Qué hacemos?', terminar: 'Terminar el servicio', asignar: '¿Quién va?', rechazar: 'No aceptar la cita', cancelar: 'Cancelar la cita' };

/** Una cita, para el equipo. El administrador además acepta, mueve y reparte. */
export default function CitaEquipo({ s, admin, varios, recargar, volver, verProyecto }) {
  const [modo, setModo] = useState(''); const [motivo, setMotivo] = useState(''); const [dias, setDias] = useState(null); const [inicio, setInicio] = useState(null); const [pueden, setPueden] = useState([]); const [ocupado, setOcupado] = useState(false); const [error, setError] = useState(''); const f = useFotos(s, true);
  async function enviar(accion, datos = {}) { setOcupado(true); setError(''); let bien = false; try { await pedirServicio(accion, { id: s.id, equipo: true, ...datos }); bien = true; await recargar(); setModo(''); if (['rechazar', 'cancelar'].includes(accion)) volver(); } catch (e) { setError(e.message); } setOcupado(false); return bien; }
  async function abrir(que, accion, pon) { setOcupado(true); setError(''); try { pon(await pedirServicio(accion, { id: s.id, equipo: true })); setModo(que); } catch (e) { setError(e.message); } setOcupado(false); }
  const j = s.jardin; const sitio = `${j.direccion}, ${j.cp} ${j.pueblo}`; const espera = s.estado === 'en_casa' && pendienteDeCambio(s); const hayAntes = f.fotos.some((x) => x.fase === 'antes');
  const Boton = ({ accion, children, ...p }) => <button className="principal" style={{ marginTop: 18 }} disabled={ocupado} onClick={() => enviar(accion)} {...p}>{children}</button>;
  const ficha = <dl className="mp-datos jn-datos">
    <div><dt>Dónde</dt><dd><a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(sitio)}`} target="_blank" rel="noreferrer">{sitio}</a>{j.indicaciones && <small>{j.indicaciones}</small>}<small>Unos {s.viaje} min de viaje</small></dd></div>
    <div><dt>Teléfono</dt><dd><a href={`tel:${j.telefono.replace(/ /g, '')}`}>{j.telefono}</a></dd></div>
    <div><dt>Jardín</dt><dd>{j.m2} m². Césped: {CESPED[j.cesped][0].toLowerCase()}. Estado: {ESTADOS_JARDIN[j.estado][0].toLowerCase()}.{j.seto > 0 && ` ${j.seto} m de seto, ${ALTURAS[j.altura][0].toLowerCase()}.`}</dd></div>
    <div><dt>Trabajo</dt><dd>{s.tipo === 'visita' ? 'Visita' : 'Servicio'}, {textoMinutos(s.minutos)}. {s.presupuesto_id ? 'Con presupuesto aceptado' : <b>{euros(s.precio)}</b>}{s.precio_pedido && <small>Pidió {euros(s.precio_pedido)} y aceptó el cambio</small>}</dd></div>
    {varios && <div><dt>Va</dt><dd>{varios.find((x) => x.id === s.jardinero_id)?.nombre}</dd></div>}
    {Number(s.descuento) > 0 && <div><dt>Visita</dt><dd>Descontada: {euros(s.descuento)}</dd></div>}
    {s.nota && <div><dt>Nos dice</dt><dd>{s.nota}</dd></div>}</dl>;
  return <div className="dis">
    <div className="dis-cab"><button aria-label="Volver" onClick={() => (modo ? setModo('') : volver())}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div>
    <div className="dis-cuerpo" key={modo}>
      <h1>{TITULO[modo] || quien(s)}</h1>
      {modo === 'mover' ? <><Huecos dias={dias} elegido={inicio} elegir={setInicio}/><Boton disabled={!inicio || ocupado} onClick={() => enviar('mover', { inicio })}>Mover y avisar al cliente</Boton></>
        : modo === 'asignar' ? <><div className="dis-ops">{pueden.map((p) => <button key={p.id} className="dis-op" aria-pressed={p.id === s.jardinero_id} disabled={ocupado} onClick={() => enviar('asignar', { jardinero: p.id })}>{p.nombre}</button>)}</div>{!pueden.length && <p className="ayuda">No hay nadie libre a esa hora.</p>}</>
        : modo === 'terminar' ? <Terminar s={s} f={f} enviar={enviar} ocupado={ocupado}/>
        : modo === 'distinto' ? <Distinto s={s} f={f} enviar={enviar} ocupado={ocupado}/>
        : modo === 'decidir' ? <DecidirAqui s={s} enviar={enviar} ocupado={ocupado}/>
        : modo === 'firma' ? <><VerFotos titulo="Antes" fotos={f.fotos.filter((x) => x.fase === 'antes')}/><VerFotos titulo="Después" fotos={f.fotos.filter((x) => x.fase === 'despues')}/><div style={{ height: 18 }}/><Firmar s={s} nombre={quien(s)} firmar={async (x) => { await pedirServicio('firmar', { id: s.id, equipo: true, ...x }); await recargar(); setModo(''); }}/></>
        : modo === 'cancelar' ? <Cancelar s={s} enviar={enviar} ocupado={ocupado}/>
        : modo === 'rechazar' ? <><label className="jn-campo">Qué le decimos al cliente<textarea rows={3} maxLength={300} placeholder="Ese día va a helar. Elige otro en la app, por favor." value={motivo} onChange={(e) => setMotivo(e.target.value)}/></label><Boton onClick={() => enviar(modo, { motivo })}>{TITULO[modo]}</Boton></>
        : <>
          <p className="ayuda">{ETIQUETA[s.estado]} · {diaTexto(enMadrid(s.inicio).dia)}, de {hora(s.inicio)} a {hora(s.fin)}</p>
          {s.estado === 'en_casa' ? <>
            {espera ? <div className="jn-aviso" role="status"><p><b>Esperando al cliente.</b> {s.cambio.que}. {s.cambio.precio === null ? s.cambio.motivo : `Precio nuevo: ${euros(s.cambio.precio)}, ${textoMinutos(s.cambio.minutos)}.`}</p>{s.cambio.choca && <p style={{ marginTop: 8 }}>Con ese tiempo se pisa tu cita siguiente. Avisa a la oficina.</p>}<button className="principal" onClick={() => setModo('decidir')}>Que decida en este móvil</button><button className="suave" disabled={ocupado} onClick={recargar}>Mirar si ha contestado</button></div>
              : <>{s.cambio?.decision && <p className="jn-texto" role="status"><b>{s.cambio.decision === 'acepta' ? `El cliente acepta: ${euros(s.precio)}, ${textoMinutos(s.minutos)}.` : 'El cliente quiere solo lo reservado.'}</b></p>}
                <h2>Cómo está el jardín</h2><HacerFotos s={s} fase="antes" fotos={f.fotos} cargar={f.cargar}/>
                <Boton accion="empezar" disabled={!hayAntes || ocupado}>Empezar a trabajar</Boton>{!hayAntes && f.cargadas && <><p className="ayuda">Haz al menos una foto antes de empezar.</p><SinFotos seguir={(m) => enviar('empezar', { sinFotos: m })} ocupado={ocupado}/></>}
                {s.tipo === 'servicio' && !s.cambio && !s.presupuesto_id && <button className="suave" onClick={() => setModo('distinto')}>No es como en la solicitud</button>}</>}
          </> : null}
          {s.estado === 'en_marcha' && <><p className="jn-texto">Has empezado a las {hora(s.empezado_el)}. Hay {textoMinutos(s.minutos)} reservados.</p><button className="principal" onClick={() => setModo('terminar')}>He terminado</button>{s.proyecto_id && <Material s={s}/>}</>}
          {s.estado === 'terminado' && <><p className="jn-texto">El cliente puede firmar en su móvil o en este.</p><button className="principal" onClick={() => setModo('firma')}>Que firme en este móvil</button></>}
          {s.estado === 'solicitado' && admin && <Boton accion="aceptar">Aceptar la cita</Boton>}
          {s.estado === 'aceptado' && <Boton accion="camino">Voy de camino</Boton>}
          {s.estado === 'de_camino' && <><Boton accion="llegar">He llegado</Boton><p className="ayuda">Púlsalo al llegar: con más de 30 minutos de retraso, el cliente no paga la reserva.</p></>}
          {admin && <Dinero s={s} enviar={enviar} ocupado={ocupado}/>}
          {ficha}
          {admin && s.proyecto_id && verProyecto && <button className="jn-cita" style={{ marginTop: 16 }} onClick={() => verProyecto(s.proyecto_id)}><span><b>Ver el proyecto</b><small>Presupuesto, fotos, facturas y rentabilidad</small></span><Icon.Chevron size={16}/></button>}
          <NotaSitio key={s.sitio?.nota_equipo || ''} s={s} enviar={enviar} ocupado={ocupado}/>
          {['solicitado', 'aceptado'].includes(s.estado) && <button className="suave" disabled={ocupado} onClick={() => abrir('mover', 'huecos', (r) => { setDias(r.dias); setInicio(null); })}>Mover a otro día</button>}
          {admin && varios && ['solicitado', 'aceptado'].includes(s.estado) && <button className="suave" disabled={ocupado} onClick={() => abrir('asignar', 'asignar', (r) => setPueden(r.pueden))}>Cambiar de jardinero</button>}
          {s.estado === 'solicitado' && admin && <button className="suave" onClick={() => setModo('rechazar')}>No aceptar</button>}
          {['aceptado', 'de_camino', 'en_casa'].includes(s.estado) && <button className="suave" onClick={() => setModo('cancelar')}>Cancelar la cita</button>}
          {s.estado !== 'en_casa' && <VerFotos titulo="Antes" fotos={f.fotos.filter((x) => x.fase === 'antes')}/>}<VerFotos titulo="Lo que era distinto" fotos={f.fotos.filter((x) => x.fase === 'distinto')}/><VerFotos titulo="Después" fotos={f.fotos.filter((x) => x.fase === 'despues')}/>
        </>}
      {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
    </div>
  </div>;
}
