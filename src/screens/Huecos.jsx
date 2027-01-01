import { useState } from 'react';
import { diaTexto, enMadrid, horaTexto } from '../lib/jardineria';

/** Días y horas libres. Lo usan el cliente, para pedir o cambiar, y el equipo, para mover. */
export function Huecos({ dias, elegido, elegir }) {
  const [dia, setDia] = useState(() => (elegido && enMadrid(elegido).dia) || dias[0]?.dia); const horas = dias.find((d) => d.dia === dia)?.horas || [];
  if (!dias.length) return <p className="ayuda">No queda ningún hueco en las próximas semanas.</p>;
  return <>
    <div className="jn-dias" role="group" aria-label="Día">{dias.map((d) => <button key={d.dia} type="button" aria-pressed={d.dia === dia} aria-label={diaTexto(d.dia)} onClick={() => { setDia(d.dia); elegir(null); }}><small>{diaTexto(d.dia, { weekday: 'short' })}</small><b>{Number(d.dia.slice(8))}</b><small>{diaTexto(d.dia, { month: 'short' })}</small></button>)}</div>
    <div className="jn-horas" role="group" aria-label="Hora">{horas.map((h) => <button key={h.inicio} type="button" aria-pressed={h.inicio === elegido} onClick={() => elegir(h.inicio)}>{horaTexto(h.min)}</button>)}</div>
  </>;
}
