import { useRef, useState } from 'react';
import { Icon } from '../icons';
import { ideasDeNombre, nombreComun, nombreLibre, sinDistinguir, sinMote } from '../lib/nombres';
import { porQue } from '../lib/useSelva';
import { Foto, Op } from './MisPlantas';

/** Ponerle nombre a una planta. Si hay otra de la misma especie, propone cómo distinguirlas. */
export function Mote({ s, planta, listo }) {
  const { especie, zona } = s.contexto(planta); const otras = s.iguales(planta); const camara = useRef();
  const ideas = ideasDeNombre(s.plantas, planta, especie, zona?.nombre);
  const [nombre, setNombre] = useState(otras.length && sinMote(planta, especie) ? ideas[0] : planta.nombre); const [ocupado, setOcupado] = useState(false); const [fallo, setFallo] = useState('');
  const limpio = nombre.trim(); const cogido = limpio && nombreLibre(s.plantas, limpio, planta.id) !== limpio;
  async function guardar(e) {
    e.preventDefault(); if (ocupado) return; if (!limpio) { setFallo('Escribe un nombre.'); return; }
    if (cogido) { setFallo(`Ya hay otra que se llama ${limpio}. Ponle otro para no confundirlas.`); return; }
    setOcupado(true); setFallo(''); try { if (limpio !== planta.nombre) await s.editarPlanta(planta.id, { nombre: limpio }); listo(); } catch (x) { console.error('[mote]', x.message); setFallo(porQue(x)); setOcupado(false); }
  }
  async function retratar(ev) { const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return; setOcupado(true); setFallo(''); try { await s.ponerFoto(planta, f); } catch (x) { console.error('[foto]', x.message); setFallo('No se ha podido guardar la foto. Prueba con otra.'); } finally { setOcupado(false); } }
  return (
    <>
      <h1>¿Cómo la llamamos?</h1>
      <p className="ayuda">{otras.length ? `Tienes ${otras.length === 1 ? 'otra igual' : `otras ${otras.length} iguales`}: ${otras.slice(0, 3).map((p) => p.nombre).join(', ')}${otras.length > 3 ? '…' : ''}. Con un nombre y una foto no las confundes.` : `Es tu ${nombreComun(planta, especie).toLowerCase()}. Ponle el nombre que quieras.`}</p>
      <div className="mp-portada"><Foto s={s} planta={planta}/><input ref={camara} type="file" accept="image/*" hidden onChange={retratar}/><button type="button" disabled={ocupado} onClick={() => camara.current?.click()}><Icon.Camera size={18}/> {s.mias[planta.id] ? 'Cambiar foto' : 'Hacerle una foto'}</button></div>
      <form className="mp-cp" onSubmit={guardar}><label htmlFor="mote">Su nombre</label><div><input id="mote" maxLength={80} autoComplete="off" placeholder="Por ejemplo, Paca" value={nombre} onChange={(e) => { setNombre(e.target.value); setFallo(''); }}/><button disabled={ocupado}>Guardar</button></div>{fallo && <p className="mp-fallo" role="alert">{fallo}</p>}</form>
      {ideas.length > 0 && <><p className="dis-grupo">Ideas</p><div className="mp-sitios">{ideas.map((i) => <button key={i} type="button" aria-pressed={limpio === i} onClick={() => { setNombre(i); setFallo(''); }}>{i}</button>)}</div></>}
    </>
  );
}

const TOPE = 12; // más que eso es una jardinera o un seto: se cuidan juntas
/** Un grupo apuntado como una sola: o van juntas, o cada una en su maceta. */
export function Cuantas({ s, planta, listo }) {
  const [ocupado, setOcupado] = useState(false); const [fallo, setFallo] = useState(''); const n = planta.unidades; const mia = planta.customer_id === s.yo;
  async function separar() { if (ocupado) return; setOcupado(true); setFallo(''); try { await s.separar(planta); listo(); } catch (x) { console.error('[separar]', x.message); setFallo(porQue(x)); s.cargar(); setOcupado(false); } }
  return (
    <>
      <p className="ayuda">{planta.nombre}</p><h1>Son {n}. ¿Cómo las tienes?</h1>{fallo && <p className="dis-error" role="alert" style={{ marginTop: 12 }}>{fallo}</p>}
      <div className="mp-ops">
        <Op icono="🪴" sub="Una sola ficha: se riegan a la vez" disabled={ocupado} onClick={listo}>Juntas, en la misma maceta o jardinera</Op>
        {n > 1 && n <= TOPE && mia && <Op icono="🌿" sub={`${n} fichas, cada una con su nombre y su riego`} disabled={ocupado} onClick={separar}>{ocupado ? 'Separando…' : 'Cada una en su maceta'}</Op>}
      </div>
      {!mia && <p className="ayuda">Para separarlas tiene que hacerlo quien las añadió.</p>}
    </>
  );
}

/** Si dos plantas se llaman igual, se ofrece ponerles nombre. De una en una. */
export function PonerNombres({ s, ir }) {
  const p = sinDistinguir(s.plantas); if (!p) return null; const cuantas = s.plantas.filter((q) => q.nombre === p.nombre).length;
  return <button className="mp-fila" onClick={() => ir('mote', { plantaId: p.id })}><span><small>Para no confundirlas</small>{cuantas > 1 ? `Tienes ${cuantas} que se llaman ${p.nombre}` : `Ponle otro nombre a ${p.nombre}`}</span><em>Ponerles nombre</em></button>;
}
