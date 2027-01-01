import { useCallback, useEffect, useState } from 'react';
import { Phone } from '../components';
import { Icon } from '../icons';
import { useCustomer } from '../context/CustomerContext';
import { signOut } from '../lib/auth';
import { diaTexto, enMadrid, textoMinutos } from '../lib/jardineria';
import { pedirServicio } from '../lib/servicios-datos';
import CitaEquipo, { ETIQUETA, hora, quien } from './CitaEquipo';

const por = (x) => enMadrid(x.inicio).dia;
/** La pantalla del jardinero: sus citas de hoy y las que vienen. Es lo primero que ve al entrar con su cuenta. */
export default function Jornada({ onCliente, onAvisos }) {
  const { customer } = useCustomer(); const [d, setD] = useState(null); const [error, setError] = useState(''); const [id, setId] = useState(null); const [pestana, setPestana] = useState('hoy');
  const cargar = useCallback(async () => { try { setD(await pedirServicio('agenda', { mias: true })); setError(''); } catch (e) { setError(e.message); } }, []);
  useEffect(() => { cargar(); const ver = () => { if (document.visibilityState === 'visible') cargar(); }; document.addEventListener('visibilitychange', ver); const i = setInterval(ver, 45000); return () => { document.removeEventListener('visibilitychange', ver); clearInterval(i); }; }, [cargar]);
  const s = id && d?.citas.find((x) => x.id === id); if (s) return <Phone><CitaEquipo key={s.id} s={s} recargar={cargar} volver={() => setId(null)}/></Phone>;

  const activas = (d?.citas || []).filter((x) => x.estado !== 'firmado'); const hoy = (d?.citas || []).filter((x) => por(x) === d.hoy); const atrasadas = activas.filter((x) => por(x) < d.hoy); const siguientes = activas.filter((x) => por(x) > d.hoy); const dias = [...new Set(siguientes.map(por))];
  const fila = (x) => <button key={x.id} className="jn-cita" onClick={() => setId(x.id)}><span><b>{hora(x.inicio)} · {quien(x)}</b><small>{x.jardin.direccion}, {x.jardin.pueblo}</small><small>{x.tipo === 'visita' ? 'Visita' : 'Servicio'}, {textoMinutos(x.minutos)}</small><em className={`e-${x.estado}`}>{ETIQUETA[x.estado]}</em></span><Icon.Chevron size={16}/></button>;
  return <Phone><div className="dis">
    <div className="dis-cuerpo jor">
      <p className="jor-hola">{d?.yo?.nombre || customer?.nombre}</p>
      <h1>{{ hoy: 'Tu día', proximos: 'Próximos días', cuenta: 'Tu cuenta' }[pestana]}</h1>
      {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error} <button className="suave" onClick={cargar}>Probar otra vez</button></p>}{!d && !error && <p className="ayuda">Cargando…</p>}
      {d && pestana === 'hoy' && <><p className="ayuda">{diaTexto(d.hoy)}. {hoy.length ? `${hoy.length} ${hoy.length === 1 ? 'cita' : 'citas'}.` : 'Hoy no tienes citas.'}</p>
        {atrasadas.length > 0 && <><h2>Sin cerrar</h2>{atrasadas.map(fila)}</>}<div style={{ marginTop: 18 }}>{hoy.map(fila)}</div></>}
      {d && pestana === 'proximos' && <>{dias.map((k) => <div key={k}><h2>{diaTexto(k)}</h2>{siguientes.filter((x) => por(x) === k).map(fila)}</div>)}{!dias.length && <p className="ayuda">No hay nada en las próximas dos semanas.</p>}</>}
      {pestana === 'cuenta' && <div className="dis-ops"><button className="jn-cita" onClick={onAvisos}><span><b>Notificaciones</b><small>Citas nuevas y cambios en este móvil</small></span><Icon.Chevron size={16}/></button><button className="jn-cita" onClick={onCliente}><span><b>Ver la app como cliente</b><small>Tienda, tus plantas y tu tarjeta</small></span><Icon.Chevron size={16}/></button><button className="suave" onClick={signOut}>Cerrar sesión</button></div>}
    </div>
    <div className="jor-pie" role="tablist">{[['hoy', 'Hoy'], ['proximos', 'Próximos'], ['cuenta', 'Cuenta']].map(([k, t]) => <button key={k} role="tab" aria-selected={pestana === k} onClick={() => setPestana(k)}>{t}</button>)}</div>
  </div></Phone>;
}
