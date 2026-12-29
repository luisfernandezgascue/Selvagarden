import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';
import { SINTOMAS } from '../lib/sintomas';
import { apuntarFoto, saldoFotos } from '../lib/plantas';
import { hayFotos, textoSaldo } from '../lib/fotos-ia';
import { enlaceWhatsApp } from '../lib/contacto';
import { prepararFoto } from '../lib/foto';
import { consultarIA } from '../lib/ia';
import { porQue } from '../lib/useSelva';
import { Op, PideCP } from './MisPlantas';
import Remedios from './Remedios';

/** Una foto, una consulta a la IA y su respuesta. Dice antes cuántas quedan; si no quedan, no deja gastar y ofrece otra salida. */
export function ConsultaFoto({ s, ruta, elegirFoto = 'Hacer una foto', boton, pensando, titulo, salida, alTener, despues, children }) {
  const fileRef = useRef(); const [saldo, setSaldo] = useState(undefined); const [foto, setFoto] = useState(null); const [estado, setEstado] = useState(''); const [texto, setTexto] = useState(null); const [necesita, setNecesita] = useState([]); const [error, setError] = useState('');
  const mirarSaldo = useCallback(() => saldoFotos().then(setSaldo), []);
  useEffect(() => { mirarSaldo(); }, [mirarSaldo]);
  async function elegir(e) {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    setFoto(null); setTexto(null); setError(''); setEstado('preparando');
    try { setFoto(await prepararFoto(file)); } catch (err) { setError(err.message); } finally { setEstado(''); }
  }
  async function analizar() {
    setEstado('pensando'); setError('');
    try { const r = await consultarIA(ruta, foto); setTexto(r.texto); setNecesita(r.necesita); alTener?.(r.texto); } catch (e) { setError(e.message); } finally { setEstado(''); mirarSaldo(); }
  }
  const hay = saldo === null || hayFotos(saldo); // si no se puede leer el saldo, decide el servidor
  const masConCP = saldo && saldo.grupo === 'sin_cp' && saldo.motivo !== 'parada' && saldo.motivo !== 'reservada';
  return (
    <div className="mp-foto">
      <input ref={fileRef} type="file" accept="image/*" onChange={elegir} hidden/>
      {error && <p className="dis-error" role="alert">{error}</p>}
      {foto && <img className={texto ? 'chica' : ''} src={foto} alt="La foto que has elegido"/>}
      {texto && <div className="mp-respuesta" role="status"><b>{titulo}</b><p>{texto}</p>{children?.(texto)}</div>}
      {texto && despues?.(necesita)}
      {texto && <button className="suave" onClick={() => { setTexto(null); setFoto(null); }}>Probar con otra foto</button>}
      {saldo !== undefined && !texto && (hay ? (
        foto ? <><button className="principal" disabled={Boolean(estado)} onClick={analizar}>{estado === 'pensando' ? pensando : boton}</button><button className="suave" disabled={Boolean(estado)} onClick={() => fileRef.current?.click()}>Elegir otra foto</button></>
          : <button className="principal" disabled={Boolean(estado)} onClick={() => fileRef.current?.click()}><Icon.Camera size={20}/> {estado === 'preparando' ? 'Preparando la foto…' : elegirFoto}</button>
      ) : salida)}
      {saldo && <p className="ayuda" role="status">{textoSaldo(saldo)}</p>}
      {masConCP && <PideCP s={s} siempre texto="Si vives en Navarra o cerca, tienes más fotos al mes." alGuardar={mirarSaldo}/>}
    </div>
  );
}

/** «¿Qué le pasa?»: dos toques, sin IA. La foto queda para cuando no se ve claro. */
export function Guia({ s, planta, listo, verProducto }) {
  const [sin, setSin] = useState(null); const [op, setOp] = useState(null); const [conFoto, setConFoto] = useState(false); const [dicho, setDicho] = useState(''); const [fallo, setFallo] = useState('');
  async function resolver(o) {
    setOp(o); setDicho(''); setFallo('');
    if (!planta || o.leve) return;
    try { await s.responder(planta, 'sintoma', { respuesta: `${sin.id}-${o.id}`, motivo: o.causa }); setDicho('Apuntado en su ficha.'); } catch (e) { setFallo(e.aviso || 'No se ha podido apuntar en su ficha.'); }
  }
  async function hechoTodo() { setFallo(''); try { await s.responder(planta, 'cura', {}); listo(); } catch (e) { setFallo(porQue(e)); } }
  async function regada() { try { await s.responder(planta, 'riego', {}); setDicho('Regada. Apuntado en su ficha.'); setOp({ ...op, regada: false }); } catch (e) { setFallo(porQue(e)); } }
  const whatsapp = enlaceWhatsApp(`Hola, Selva Garden. Mi planta${planta ? ` (${planta.nombre})` : ''}: ${sin?.texto || 'no sé qué le pasa'}. ¿Me ayudáis?`);
  const bloqueFoto = (
    <ConsultaFoto s={s} ruta="/api/diagnose" boton="Analizar esta planta" pensando="Mirando tu planta…" titulo="Lo que vemos en la foto" alTener={(t) => planta && apuntarFoto(planta, t, s.yo)} salida={whatsapp && <a className="principal" href={whatsapp} target="_blank" rel="noopener noreferrer">Preguntar a la tienda</a>}
      despues={(necesita) => <Remedios s={s} planta={planta} necesita={necesita} verProducto={verProducto}/>}/>
  );

  if (op) return (
    <>
      <p className="ayuda">{sin.texto} · {op.texto}</p><h1>{op.causa}</h1>
      {op.grave && <p className="dis-aviso">Conviene hacerlo hoy.</p>}
      <h2>Qué hacer</h2><ol className="mp-pasos">{op.hacer.map((h) => <li key={h}>{h}</li>)}</ol>
      <Remedios s={s} planta={planta} necesita={op.necesita} verProducto={verProducto}/>
      {dicho && <p className="mp-hecho" role="status"><span>{dicho}</span></p>}{fallo && <p className="dis-error" role="alert">{fallo}</p>}
      {planta && op.regada && <button className="principal" onClick={regada}>Ya la he regado</button>}
      {planta && !op.leve ? <>{op.regada === undefined && <button className="principal" onClick={hechoTodo}>Ya lo he hecho</button>}<button className={op.regada === false ? 'principal' : 'suave'} onClick={listo}>{op.regada === false ? 'Listo' : 'Lo haré luego'}</button><p className="ayuda">En una semana te preguntamos cómo sigue.</p></> : <button className="principal" onClick={listo}>Entendido</button>}
      {op.grave && whatsapp && <a className="suave" href={whatsapp} target="_blank" rel="noopener noreferrer">Preguntar a la tienda</a>}
      <button className="suave" onClick={() => { setOp(null); setConFoto(false); }}>No es esto</button>
    </>
  );
  if (sin) return (
    <>
      <h1>{sin.pregunta}</h1>{sin.ayuda && <p className="ayuda">{sin.ayuda}</p>}
      <div className="mp-ops">{sin.opciones.map((o) => <Op key={o.id} onClick={() => resolver(o)}>{o.texto}</Op>)}</div>
      <button className="suave" style={{ marginTop: 14 }} onClick={() => setSin(null)}>Es otra cosa</button>
    </>
  );
  if (conFoto) return (
    <>
      {planta && <p className="ayuda">{planta.nombre}</p>}<h1>Enséñanosla</h1><p className="ayuda">Que se vea la planta entera, con luz de día. Si hay manchas o bichos, de cerca.</p>
      {bloqueFoto}
      <button className="suave" style={{ marginTop: 8 }} onClick={() => setConFoto(false)}>Mejor sin foto, con preguntas</button>
    </>
  );
  return (
    <>
      {planta && <p className="ayuda">{planta.nombre}</p>}<h1>¿Qué le ves?</h1>
      <div className="mp-sintomas">{SINTOMAS.map((x) => <button key={x.id} onClick={() => setSin(x)}><i aria-hidden="true">{x.icono}</i>{x.texto}</button>)}</div>
      <button className="mp-nose" onClick={() => setConFoto(true)}><Icon.Camera size={20}/> No lo tengo claro: hacer una foto</button>
    </>
  );
}

export function InspirarRamo({ s, tienda }) {
  return (
    <>
      <h1>¿Un ramo que te gustó?</h1><p className="ayuda">Enséñanos una foto y te decimos qué flores lleva y cuánto suele costar.</p>
      <ConsultaFoto s={s} ruta="/api/ramo-inspiration" elegirFoto="Elegir la foto" boton="Analizar este ramo" pensando="Mirando el ramo…" titulo="Lo que vemos en el ramo" salida={<button className="principal" onClick={tienda}>Ver nuestros ramos</button>}>
        {(t) => { const w = enlaceWhatsApp(`Hola, Selva Garden. Me gustaría un ramo parecido a este: ${t.slice(0, 200)}`); return w && <a className="principal" href={w} target="_blank" rel="noopener noreferrer">Pedir por WhatsApp</a>; }}
      </ConsultaFoto>
    </>
  );
}
