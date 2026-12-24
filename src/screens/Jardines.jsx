import { useState, useEffect } from 'react';
import { Phone } from '../components';
import { Icon } from '../icons';
import { supabase } from '../lib/supabase';
import { euros } from '../lib/precio';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const ESPACIOS = { terraza: 'Terraza', balcon: 'Balcón', atico: 'Ático', patio: 'Patio', jardin: 'Jardín' };
const dolares = (n) => `${Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
const pct = (a, b) => (b ? `${((a / b) * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %` : '0 %');

/** Solo administradores: cuántos diseños se hacen, qué cuestan y cuántos acaban en compra. */
export default function Jardines({ onClose }) {
  const esteAnio = new Date().getFullYear();
  const [anio, setAnio] = useState(esteAnio); const [d, setD] = useState(null); const [error, setError] = useState('');
  const [tope, setTope] = useState(''); const [aviso, setAviso] = useState('');
  useEffect(() => {
    let vivo = true; setD(null); setError('');
    supabase.rpc('resumen_disenos', { anio }).then(({ data, error: e }) => { if (!vivo) return; if (e) { console.error('[jardines]', e.message); setError('No hemos podido cargar los datos. Inténtalo de nuevo.'); } else { setD(data); setTope(String(data.tope)); } });
    return () => { vivo = false; };
  }, [anio]);

  async function guardarTope() {
    const n = Number(tope.replace(',', '.')); if (!(n >= 0) || tope.trim() === '') { setAviso('Escribe un número.'); return; }
    const { data, error: e } = await supabase.from('diseno_ajustes').update({ tope_anual: n }).eq('id', true).select('tope_anual');
    if (e || !data?.length) { setAviso('No se ha podido guardar.'); return; }
    setD((x) => ({ ...x, tope: n })); setAviso('Guardado.');
  }

  const parte = d ? Math.min(100, d.tope > 0 ? (d.coste / d.tope) * 100 : 100) : 0;
  return (
    <Phone>
      <div className="dis">
        <div className="dis-cab"><button aria-label="Volver" onClick={onClose}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div>
        <div className="dis-cuerpo">
          <h1>Diseños de jardín</h1>
          <div className="dis-seg" style={{ marginTop: 14 }}>{[esteAnio - 1, esteAnio].map((a) => <button key={a} aria-pressed={a === anio} onClick={() => setAnio(a)}>{a}</button>)}</div>
          {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          {!d && !error && <p className="ayuda">Cargando…</p>}
          {d && <>
            <div className="jar-cifras">
              <div><b>{d.disenos}</b><span>diseños de {d.clientes} {d.clientes === 1 ? 'cliente' : 'clientes'}</span></div>
              <div><b>{d.imagenes}</b><span>imágenes creadas</span></div>
              <div><b>{pct(d.compradores, d.clientes)}</b><span>{d.compradores} {d.compradores === 1 ? 'compró' : 'compraron'} después</span></div>
              <div><b>{euros(Number(d.ventas))}</b><span>vendidos a esos clientes</span></div>
            </div>
            <p className="ayuda" style={{ fontSize: 13 }}>Cuenta lo comprado en la app o en caja con su ficha de cliente, en los 180 días siguientes al diseño. Los pedidos de prueba también cuentan.</p>

            <h2>Gasto de inteligencia artificial</h2>
            <div className="jar-gasto"><p><b>{dolares(d.coste)}</b> de {dolares(d.tope)}</p><div className="barra"><div style={{ width: `${parte}%`, background: parte >= 80 ? '#B4553C' : undefined }}/></div>
              <p className="ayuda" style={{ fontSize: 13 }}>Te avisamos por email al 50, al 80 y al 100 %. Al llegar al tope no se crean más diseños ni imágenes.</p>
              {anio === esteAnio && <form onSubmit={(e) => { e.preventDefault(); guardarTope(); }}><label htmlFor="tope">Tope al año, en dólares</label><div><input id="tope" type="text" inputMode="decimal" value={tope} onChange={(e) => { setTope(e.target.value); setAviso(''); }}/><button type="submit">Guardar</button></div>{aviso && <p className="ayuda" role="status">{aviso}</p>}</form>}
            </div>
            {d.meses?.length > 0 && <div className="dis-lista" style={{ marginTop: 10 }}>{d.meses.map((m) => <div key={m.mes}><span>{MESES[m.mes - 1]}<small>{m.disenos} diseños · {m.imagenes} imágenes</small></span><b>{dolares(m.coste)}</b></div>)}</div>}

            <h2>Últimos diseños</h2>
            {d.ultimos?.length ? <div className="dis-lista">{d.ultimos.map((x) => <div key={x.id}><span>{x.cliente || 'Sin nombre'}<small>{[`${ESPACIOS[x.espacio] || x.espacio} de ${x.medidas?.largo} × ${x.medidas?.fondo} m`, x.municipio, new Date(x.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')}</small></span><b style={{ color: Number(x.compro) > 0 ? 'var(--c-green-dark)' : 'var(--c-gray)', fontWeight: Number(x.compro) > 0 ? 600 : 400 }}>{Number(x.compro) > 0 ? euros(Number(x.compro)) : 'Sin compra'}</b></div>)}</div> : <p className="ayuda">Todavía no hay ninguno.</p>}
          </>}
        </div>
      </div>
    </Phone>
  );
}
