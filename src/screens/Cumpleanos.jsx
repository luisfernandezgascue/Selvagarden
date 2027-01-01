import { useCallback, useEffect, useState } from 'react';
import { Phone } from '../components';
import { Icon } from '../icons';
import { nivelInfo } from '../lib/niveles';
import { euros } from '../lib/precio';
import { MESES, MOTIVOS, diasDelMes, diaYMes, entregarRegalo, miCumpleanos, ponerCumpleanos, regalosDeHoy, textoCumpleanos } from '../lib/cumpleanos';

/** En Mi Tarjeta: pone su día y ve si tiene un regalo esperando. Si no se puede leer, no sale nada. */
export function TarjetaCumpleanos() {
  const [c, setC] = useState(null); const [cambiando, setCambiando] = useState(false); const [dia, setDia] = useState(''); const [mes, setMes] = useState('');
  const [guardando, setGuardando] = useState(false); const [error, setError] = useState('');
  useEffect(() => { let vivo = true; miCumpleanos().then((r) => { if (vivo) setC(r); }).catch((e) => console.error('[cumpleaños]', e.message)); return () => { vivo = false; }; }, []);
  if (!c) return null;

  async function guardar(d, m) {
    setGuardando(true); setError('');
    try { setC(await ponerCumpleanos(d, m)); setCambiando(false); } catch (e) { console.error('[cumpleaños]', e.message); setError('No se ha podido guardar. Inténtalo de nuevo.'); }
    setGuardando(false);
  }
  const sinFecha = c.estado === 'sin_fecha'; const { titulo, texto } = textoCumpleanos(c);
  return (
    <section className={`cumple ${c.estado === 'listo' ? 'listo' : ''}`} aria-labelledby="cumple-t">
      <h3 id="cumple-t">{titulo}</h3><p role="status">{texto}</p>
      {(sinFecha || cambiando) ? (
        <form onSubmit={(e) => { e.preventDefault(); guardar(Number(dia), Number(mes)); }}>
          <div className="campos">
            <label>Día<select required value={dia} onChange={(e) => setDia(e.target.value)}><option value="">–</option>{Array.from({ length: diasDelMes(mes) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
            <label className="mes">Mes<select required value={mes} onChange={(e) => { setMes(e.target.value); if (Number(dia) > diasDelMes(e.target.value)) setDia(''); }}><option value="">–</option>{MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></label>
            <button type="submit" className="guardar" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
          {cambiando && <div className="otros"><button type="button" onClick={() => { setCambiando(false); setError(''); }}>Dejarlo como está</button><button type="button" disabled={guardando} onClick={() => { setDia(''); setMes(''); guardar(); }}>Quitar mi fecha</button></div>}
        </form>
      ) : <div className="otros"><button type="button" onClick={() => { setDia(String(c.dia)); setMes(String(c.mes)); setCambiando(true); }}>Cambiar la fecha</button></div>}
      {error && <p className="fallo" role="alert">{error}</p>}
    </section>
  );
}

/** Solo administradores: a quién le toca, entregar y deshacer. */
export default function RegalosCumpleanos({ onClose }) {
  const [d, setD] = useState(null); const [error, setError] = useState(''); const [aviso, setAviso] = useState(''); const [socio, setSocio] = useState(''); const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => { try { setD(await regalosDeHoy()); setError(''); } catch (e) { console.error('[cumpleaños]', e.message); setError('No hemos podido cargar los datos. Inténtalo de nuevo.'); } }, []);
  useEffect(() => { cargar(); }, [cargar]);
  async function apuntar(numero, deshacer = false) {
    setOcupado(true); setAviso('');
    try {
      const r = await entregarRegalo(numero, deshacer); await cargar();
      setAviso(r !== 'ok' ? `${numero}: ${MOTIVOS[r] || 'no se ha podido apuntar.'}` : deshacer ? `${numero}: deshecho.` : `${numero}: regalo entregado.`); if (r === 'ok') setSocio('');
    } catch (e) { console.error('[cumpleaños]', e.message); setAviso('No se ha podido apuntar. Inténtalo de nuevo.'); }
    setOcupado(false);
  }
  const fila = (x, pie, boton, deshacer, tope) => (
    <div key={x.socio}><span>{x.nombre || 'Sin nombre'}<small>{x.socio} · {nivelInfo(x.nivel).label} · {pie}</small>{tope && <small className="tope">Regalo de hasta {euros(tope)} de coste</small>}</span><button type="button" className={deshacer ? 'cumple-boton quita' : 'cumple-boton'} disabled={ocupado} aria-label={`${boton}: ${x.nombre || x.socio}`} onClick={() => apuntar(x.socio, deshacer)}>{boton}</button></div>
  );
  return (
    <Phone>
      <div className="dis">
        <div className="dis-cab"><button aria-label="Volver" onClick={onClose}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div>
        <div className="dis-cuerpo">
          <h1>Regalos de cumpleaños</h1><p className="ayuda">Uno al año por socio, desde su cumpleaños y durante 30 días. Este año: {d ? `${d.ano.regalos}, ${euros(d.ano.coste)} de coste como mucho` : '…'}.</p>
          {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          {!d && !error && <p className="ayuda">Cargando…</p>}
          {d && <>
            <form className="cumple-socio" onSubmit={(e) => { e.preventDefault(); if (socio.trim()) apuntar(socio.trim().toUpperCase()); }}>
              <label htmlFor="socio">Número de socio</label>
              <div><input id="socio" type="text" autoCapitalize="characters" autoComplete="off" placeholder="SG-000000" value={socio} onChange={(e) => setSocio(e.target.value)}/><button type="submit" className="cumple-boton" disabled={ocupado || !socio.trim()}>Entregar</button></div>
            </form>
            <p className="ayuda" role="status" style={{ minHeight: 22 }}>{aviso}</p>
            <h2>Les toca ahora</h2>
            {d.listos.length ? <div className="dis-lista">{d.listos.map((x) => fila(x, `hasta el ${diaYMes(x.hasta)}`, 'Entregar', false, x.tope))}</div> : <p className="ayuda">Nadie tiene un regalo pendiente.</p>}
            {d.dados.length > 0 && <><h2>Entregados en los últimos 7 días</h2><div className="dis-lista">{d.dados.map((x) => fila(x, `el ${diaYMes(x.dado_el)}`, 'Deshacer', true))}</div></>}
          </>}
        </div>
      </div>
    </Phone>
  );
}
