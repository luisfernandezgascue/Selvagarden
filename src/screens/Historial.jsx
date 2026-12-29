import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../icons';
import { historia } from '../lib/plantas';
import { ICONO, dibujosDe, otroMes, prepararHistorial, resumenRiego, semanasDe } from '../lib/historial';

const nombreMes = (mes) => { const t = new Date(`${mes}-15T12:00:00Z`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' }); return t.charAt(0).toUpperCase() + t.slice(1); };
const nombreDia = (dia, hoy) => (dia === hoy ? 'Hoy' : new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }));

/** Lo que se le ha hecho a una planta, día a día, y cuándo toca mirarla. */
export default function Historial({ s, planta }) {
  const [hechos, setHechos] = useState(null); const [mes, setMes] = useState(s.hoy.slice(0, 7)); const [dia, setDia] = useState(null);
  useEffect(() => { let vivo = true; historia(planta.id, 500).then((h) => vivo && setHechos(h)); return () => { vivo = false; }; }, [planta]);
  const lista = useMemo(() => prepararHistorial(hechos || [], planta, s.especies), [hechos, planta, s.especies]);
  const px = s.proximo(planta); const toca = px.tipo === 'tierra' && px.dia > s.hoy ? px.dia : null;
  const primero = lista.at(-1)?.dia.slice(0, 7) || mes; const ultimo = toca && toca.slice(0, 7) > s.hoy.slice(0, 7) ? toca.slice(0, 7) : s.hoy.slice(0, 7);
  const r = resumenRiego(lista, mes); const ver = lista.filter((a) => (dia ? a.dia === dia : a.dia.startsWith(mes)));
  const mover = (n) => { setMes(otroMes(mes, n)); setDia(null); };
  const dias = [...new Set(ver.map((a) => a.dia))];
  return (
    <section id="historia" className="his-caja" aria-label="Historial">
      <h2>Su historia</h2>
      <div className="his">
        <header><button aria-label="Mes anterior" disabled={mes <= primero} onClick={() => mover(-1)}><Icon.ArrowLeft size={18}/></button><p aria-live="polite">{nombreMes(mes)}<small>{r.veces ? `Regada ${r.veces === 1 ? 'una vez' : `${r.veces} veces`}${r.cada ? `, cada ${r.cada} días más o menos` : ''}` : 'Sin riegos este mes'}</small></p><button aria-label="Mes siguiente" className="gira" disabled={mes >= ultimo} onClick={() => mover(1)}><Icon.ArrowLeft size={18}/></button></header>
        <div className="his-mes" role="grid">
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <b key={d} aria-hidden="true">{d}</b>)}
          {semanasDe(mes).flat().map((d, i) => { if (!d) return <i key={`h${i}`}/>; const dib = dibujosDe(lista, d); const clase = [d === s.hoy && 'hoy', d === toca && 'toca', d === dia && 'elegido'].filter(Boolean).join(' ');
            return <button key={d} className={clase} disabled={!dib.length && d !== toca} aria-pressed={d === dia} aria-label={`${nombreDia(d, s.hoy)}${d === toca ? ', toca mirar la tierra' : ''}`} onClick={() => setDia(d === dia ? null : d)}><span>{Number(d.slice(8))}</span><em aria-hidden="true">{dib.join('')}</em></button>; })}
        </div>
        {toca?.startsWith(mes) && (!dia || dia === toca) && <p className="his-toca"><i aria-hidden="true"/>{nombreDia(toca, s.hoy)}: toca mirar la tierra</p>}
        {hechos === null ? <p className="ayuda">Cargando…</p> : dias.length ? dias.map((d) => (
          <div key={d} className="his-dia"><h3>{nombreDia(d, s.hoy)}</h3><ul>{ver.filter((a) => a.dia === d).map((a) => <li key={a.id}><i aria-hidden="true">{ICONO[a.que]}</i><div>{a.detalle && a.que === 'foto' ? <details><summary>{a.texto}</summary><p>{a.detalle}</p></details> : <>{a.texto}{a.detalle && <p>{a.detalle}</p>}</>}</div><small>{[s.nombreDe(a.de), a.hora].filter(Boolean).join(' · ')}</small></li>)}</ul></div>
        )) : !toca?.startsWith(mes) && <p className="ayuda">Este mes no hay nada apuntado.</p>}
      </div>
    </section>
  );
}
