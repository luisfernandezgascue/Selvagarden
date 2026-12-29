import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { anularInvitaciones, entrarEnCasa, invitar, juntarPlantas, mirarCodigo, sacarDeCasa, salirDeCasa } from '../lib/casa';
import { codigoBonito, codigoCompleto, limpiarCodigo, listaNombres, mensajeInvitacion, posiblesRepetidas, repartoAlSalir } from '../lib/casa-datos';
import { NO_GUARDADO, porQue } from '../lib/useSelva';
import { Foto } from './MisPlantas';

const cuantas = (n) => (n === 0 ? 'ninguna planta' : n === 1 ? '1 planta' : `${n} plantas`);
const Fallo = ({ t }) => t && <p className="dis-error" role="alert" style={{ marginTop: 12 }}>{t}</p>;
/** Hace algo una sola vez aunque se pulse dos, y enseña el fallo si lo hay. */
function useHacer() {
  const [ocupado, setOcupado] = useState(false); const [fallo, setFallo] = useState('');
  const hacer = (f) => async () => { if (ocupado) return; setOcupado(true); setFallo(''); try { await f(); } catch (e) { console.error('[casa]', e.message); setFallo(porQue(e)); } finally { setOcupado(false); } };
  return { ocupado, fallo, setFallo, hacer };
}

/** La fila de Mi Selva que lleva aquí. */
export function EntradaCasa({ s, ir }) {
  const otros = s.casa?.miembros?.filter((m) => !m.yo).map((m) => m.nombre) || [];
  return <button className="mp-diag" onClick={() => ir('casa')}><i aria-hidden="true"><Icon.Home size={22}/></i><span>{otros.length ? `En casa con ${listaNombres(otros)}` : 'Compartir mi casa'}<small>{otros.length ? 'Cuidáis las mismas plantas' : 'Cuidad las mismas plantas entre dos o más'}</small></span><Icon.Chevron size={18}/></button>;
}

// ─── Quién vive aquí ───
export function QuienVive({ s, ir, invita }) {
  const { ocupado, fallo, hacer } = useHacer(); const [sacar, setSacar] = useState(null);
  const casa = s.casa; if (!casa) return <p className="ayuda">Ahora mismo no podemos enseñarte tu casa. Vuelve a entrar en unos minutos.</p>;
  if (sacar) return (
    <>
      <h1>¿Sacar a {sacar.nombre}?</h1><p className="ayuda">Se lleva {sacar.plantas === 1 ? 'la planta que añadió' : sacar.plantas ? `las ${sacar.plantas} plantas que añadió` : 'su cuenta, sin plantas'} y deja de ver las demás en este momento.</p><Fallo t={fallo}/>
      <button className="principal" style={{ marginTop: 18 }} disabled={ocupado} onClick={hacer(async () => { await sacarDeCasa(sacar.id); await s.cargar(); setSacar(null); })}>Sí, sacar</button>
      <button className="suave" disabled={ocupado} onClick={() => setSacar(null)}>No, que se quede</button>
    </>
  );
  return (
    <>
      <h1>{s.compartida ? 'Quién vive aquí' : 'Compartir mi casa'}</h1>
      <p className="ayuda">{s.compartida ? 'Todos veis las mismas plantas. Si uno riega, a los demás se les quita la tarea.' : 'Invita a quien vive contigo. Veréis las mismas plantas y, si uno riega, al otro se le quita la tarea: así no se riega dos veces.'}</p>
      {s.compartida && <ul className="casa-gente">{casa.miembros.map((m) => <li key={m.id}><i aria-hidden="true">{m.nombre.charAt(0).toUpperCase()}</i><span><b>{m.nombre}{m.yo && ' (tú)'}</b><small>Ha añadido {cuantas(m.plantas)}</small></span>{casa.dueno && !m.yo && <button onClick={() => setSacar(m)} aria-label={`Sacar a ${m.nombre}`}>Sacar</button>}</li>)}</ul>}
      <Fallo t={fallo}/>
      {casa.dueno && invita && <button className="principal" style={{ marginTop: 18 }} onClick={() => ir('invitar')}>{s.compartida ? 'Invitar a alguien más' : 'Crear una invitación'}</button>}
      {casa.invitaciones > 0 && <div className="mp-hecho" style={{ marginTop: 12 }}><span>{casa.invitaciones === 1 ? 'Hay 1 invitación sin usar.' : `Hay ${casa.invitaciones} invitaciones sin usar.`}</span>{casa.dueno && <button disabled={ocupado} onClick={hacer(async () => { await anularInvitaciones(); await s.cargar(); })}>Anular</button>}</div>}
      <h2>Qué se comparte</h2>
      <dl className="mp-datos"><div><dt>Se ve entre todos</dt><dd>Las plantas, sus fotos, los sitios de la casa y quién ha hecho cada cosa, con su nombre de pila</dd></div><div><dt>Es de cada uno</dt><dd>Pedidos, puntos, nivel, email y teléfono</dd></div></dl>
      {s.compartida ? <button className="suave" style={{ marginTop: 18 }} onClick={() => ir('salir')}>Salir de esta casa</button> : <button className="suave" style={{ marginTop: 18 }} onClick={() => ir('entrar')}>Tengo un código</button>}
    </>
  );
}

// ─── Invitar ───
export function Invitar({ s }) {
  const { ocupado, fallo, setFallo, hacer } = useHacer(); const [codigo, setCodigo] = useState(''); const [copiado, setCopiado] = useState(false);
  const texto = codigo && mensajeInvitacion(codigo, window.location.origin);
  async function copiar() { try { await navigator.clipboard.writeText(texto); setCopiado(true); } catch { setFallo('No se ha podido copiar. Manda el código a mano.'); } }
  if (!codigo) return (
    <>
      <h1>Una invitación, una persona</h1><p className="ayuda">Creamos un código que vale 48 horas. Quien entre verá las plantas de casa y sus fotos, y tú las suyas. Mándaselo solo a quien viva contigo.</p><Fallo t={fallo}/>
      <button className="principal" style={{ marginTop: 18 }} disabled={ocupado} onClick={hacer(async () => { setCodigo((await invitar()).codigo); s.cargar(); })}>{ocupado ? 'Un momento…' : 'Crear el código'}</button>
    </>
  );
  return (
    <>
      <h1>Mándaselo ya</h1><p className="ayuda">Al salir de aquí no lo volvemos a enseñar. Si se pierde, creas otro.</p>
      <p className="casa-codigo" aria-label={`Código ${codigo.split('').join(' ')}`}>{codigoBonito(codigo)}</p>
      <a className="principal casa-enlace" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>
      <button className="suave" onClick={copiar}>{copiado ? 'Copiado' : 'Copiar el mensaje'}</button><Fallo t={fallo}/>
      <p className="ayuda">Si aún no tiene cuenta, el enlace le lleva a crearla y después a tu casa. En la app del iPhone puede hacer falta escribir el código: Mi Selva, «Tengo un código».</p>
    </>
  );
}

// ─── Entrar con un código ───
export function Entrar({ s, codigo: traido, listo, cancelar }) {
  const { ocupado, fallo, setFallo, hacer } = useHacer(); const [codigo, setCodigo] = useState(limpiarCodigo(traido)); const [casa, setCasa] = useState(null);
  const mirar = hacer(async () => { setCasa(await mirarCodigo(codigo)); });
  useEffect(() => { if (codigoCompleto(traido)) mirar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- si viene del enlace, no hay que escribir nada
  if (casa) return (
    <>
      <h1>Vas a entrar en la casa de {casa.nombre}</h1>
      <p className="ayuda">Tiene {cuantas(casa.plantas)}. {casa.mias ? `Verá ${casa.mias === 1 ? 'la tuya' : `las ${casa.mias} tuyas`} y tú las suyas, con sus fotos.` : 'Las verás y las cuidaréis entre los dos.'}</p>
      <dl className="mp-datos" style={{ marginTop: 14 }}><div><dt>Verá de ti</dt><dd>Tu nombre de pila, las plantas que añadas y lo que hagas con ellas</dd></div><div><dt>No verá</dt><dd>Pedidos, puntos, email ni teléfono</dd></div></dl><Fallo t={fallo}/>
      <button className="principal" style={{ marginTop: 18 }} disabled={ocupado} onClick={hacer(async () => { await entrarEnCasa(codigo); await s.cargar(); listo(casa.nombre); })}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
      <button className="suave" disabled={ocupado} onClick={cancelar}>Ahora no</button>
      <p className="ayuda">Puedes salir cuando quieras y llevarte las plantas que hayas añadido.</p>
    </>
  );
  return (
    <>
      <h1>Entrar en una casa</h1><p className="ayuda">Escribe el código que te han mandado. Son seis letras y números.</p>
      <form className="mp-cp" onSubmit={(e) => { e.preventDefault(); if (codigoCompleto(codigo)) mirar(); else setFallo('Al código le faltan letras: son seis.'); }}>
        <label htmlFor="codigo-casa">Código</label>
        <div><input id="codigo-casa" className="casa-escribir" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="ABC 234" value={codigoBonito(codigo)} onChange={(e) => { setCodigo(limpiarCodigo(e.target.value)); setFallo(''); }}/><button disabled={ocupado}>{ocupado ? '…' : 'Seguir'}</button></div>
      </form><Fallo t={fallo}/>
    </>
  );
}

// ─── ¿Es la misma planta? De una en una, y nunca lo decide la app ───
export function Repetidas({ s, listo }) {
  const { ocupado, fallo, hacer } = useHacer(); const [distintas, setDistintas] = useState([]);
  const pareja = posiblesRepetidas(s.plantas.filter((p) => !distintas.includes(p.id)), s.yo)[0];
  if (!pareja) return (
    <><h1>Ya estáis en casa</h1><p className="ayuda">Desde ahora veis las mismas plantas. Si uno riega, al otro se le quita la tarea.</p><button className="principal" style={{ marginTop: 18 }} onClick={listo}>Ver las plantas</button></>
  );
  const [mia, suya] = pareja; const sitio = (p) => s.contexto(p).zona?.nombre || 'Sin sitio todavía';
  return (
    <>
      <h1>¿Es la misma planta?</h1><p className="ayuda">La habéis apuntado los dos. Si es la misma, dejamos una con la historia de las dos.</p>
      <div className="mp-rejilla casa-dos">{[mia, suya].map((p) => <div key={p.id}><Foto s={s} planta={p}/><b>{p.nombre}</b><small>{s.nombreDe(p.customer_id) ? `De ${s.nombreDe(p.customer_id)}` : 'Tuya'} · {sitio(p)}</small></div>)}</div><Fallo t={fallo}/>
      <div className="mp-botones"><button className="fuerte" disabled={ocupado} onClick={hacer(async () => { await juntarPlantas(mia.id, suya.id); await s.cargar(); })}>Es la misma</button><button disabled={ocupado} onClick={() => setDistintas([...distintas, mia.id])}>Son dos</button></div>
    </>
  );
}

// ─── Salir ───
export function Salir({ s, listo, cancelar }) {
  const { ocupado, fallo, hacer } = useHacer(); const { conmigo, seQuedan } = repartoAlSalir(s.plantas, s.yo);
  const Grupo = ({ titulo, plantas, nada }) => <><h2>{titulo}</h2>{plantas.length ? <ul className="mp-historia">{plantas.map((p) => <li key={p.id}><span>{p.nombre}</span><small>{s.contexto(p).zona?.nombre}</small></li>)}</ul> : <p className="ayuda">{nada}</p>}</>;
  return (
    <>
      <h1>Salir de esta casa</h1><p className="ayuda">Cada uno se queda con las plantas que añadió. Los demás dejan de ver las tuyas, y tú las suyas, en este momento.</p>
      <Grupo titulo="Te llevas" plantas={conmigo} nada="No has añadido ninguna: tu lista queda vacía."/><Grupo titulo="Se quedan" plantas={seQuedan} nada="No queda ninguna."/><Fallo t={fallo}/>
      <button className="principal" style={{ marginTop: 20 }} disabled={ocupado} onClick={hacer(async () => { await salirDeCasa(); await s.cargar(); listo(); })}>{ocupado ? 'Un momento…' : 'Salir'}</button>
      <button className="suave" disabled={ocupado} onClick={cancelar}>Me quedo</button>
    </>
  );
}

/** Una planta recién comprada, en una casa compartida: antes de ponerla se pregunta, por si es un regalo. */
export function CompraNueva({ s }) {
  const [ocupado, setOcupado] = useState(false); const [fallo, setFallo] = useState('');
  const c = s.porPoner[0]; if (!c) return null;
  async function poner() { if (ocupado) return; setOcupado(true); setFallo(''); try { await s.ponerCompra(c); } catch (e) { console.error('[compra]', e.message); setFallo(NO_GUARDADO); } finally { setOcupado(false); } }
  return (
    <div className="mp-cp">
      <p className="mp-pregunta">Has comprado {c.nombre}. ¿La ponemos en casa?<small>Todavía no la ve nadie más. Si es un regalo, di que no.</small></p>{fallo && <p className="mp-fallo" role="alert">{fallo}</p>}
      <div><button className="ancho" disabled={ocupado} onClick={poner}>Sí, ponla</button><button className="tenue" disabled={ocupado} onClick={() => s.apartarCompra(c)}>No</button></div>
    </div>
  );
}
