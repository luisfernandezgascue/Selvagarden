import { useCallback, useEffect, useState } from 'react';
import { Phone } from '../components';
import { Icon } from '../icons';
import { supabase } from '../lib/supabase';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const GRUPOS = { equipo: 'Equipo', compra: 'Ya han comprado', navarra: 'Navarra, sin compra', cerca: 'Provincias cercanas', resto: 'Resto de España', sin_cp: 'Sin código postal' };
const dolares = (n, d = 2) => `${Number(n).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d })} $`;
const fotos = (n) => `${n} ${Number(n) === 1 ? 'foto' : 'fotos'}`; const personas = (n) => `${n} ${Number(n) === 1 ? 'persona' : 'personas'}`;
const QUE_PASA = (parte, encendida) => (!encendida ? 'Paradas a mano. Los clientes usan la guía de síntomas, que no gasta.' : parte >= 1.5 ? 'Paradas para todos hasta el día 1.' : parte >= 1 ? 'Solo para clientes que ya han comprado.' : parte >= 0.8 ? 'En ahorro: foto más pequeña y una al mes fuera de Navarra.' : 'Funcionando con normalidad.');

/** Solo administradores: cuánto se gasta en fotos con IA, quién las hace y el botón para pararlas. */
export default function FotosIA({ onClose }) {
  const [d, setD] = useState(null); const [error, setError] = useState(''); const [tope, setTope] = useState(''); const [aviso, setAviso] = useState('');
  const cargar = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('resumen_fotos_ia', { anio: new Date().getFullYear() });
    if (e) { console.error('[fotos-ia]', e.message); setError('No hemos podido cargar los datos. Inténtalo de nuevo.'); return; }
    setD(data); setTope(String(data.tope_mes)); setError('');
  }, []);
  useEffect(() => { cargar(); }, [cargar]);
  async function cambiar(c, dicho) {
    const { data, error: e } = await supabase.from('ia_ajustes').update(c).eq('id', true).select('id');
    if (e || !data?.length) { setAviso('No se ha podido guardar.'); return; }
    await cargar(); setAviso(dicho);
  }
  function guardarTope(ev) { ev.preventDefault(); const n = tope.trim() === '' ? NaN : Number(tope.replace(',', '.')); if (!(n >= 0 && n <= 1000)) { setAviso('Escribe un número entre 0 y 1000.'); return; } cambiar({ tope_mes: n }, 'Guardado.'); }

  const parte = d ? (Number(d.tope_mes) > 0 ? d.gasto_mes / d.tope_mes : 9) : 0;
  return (
    <Phone>
      <div className="dis">
        <div className="dis-cab"><button aria-label="Volver" onClick={onClose}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div>
        <div className="dis-cuerpo">
          <h1>Fotos con IA</h1><p className="ayuda">«¿Qué le pasa?» con foto e «Inspirar un ramo».</p>
          {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          {!d && !error && <p className="ayuda">Cargando…</p>}
          {d && <>
            <h2>Este mes</h2>
            <div className="jar-gasto"><p><b>{dolares(d.gasto_mes)}</b> de {dolares(d.tope_mes, 0)}</p><div className="barra"><div style={{ width: `${Math.min(100, parte * 100)}%`, background: parte >= 0.8 ? '#B4553C' : undefined }}/></div>
              <p className="ayuda" role="status">{QUE_PASA(parte, d.encendida)}</p>
              <form onSubmit={guardarTope}><div><label htmlFor="tope">Tope al mes ($)</label><input id="tope" type="text" inputMode="decimal" value={tope} onChange={(e) => { setTope(e.target.value); setAviso(''); }}/></div><button type="submit">Guardar</button></form>
              <button className="dis-fila" role="switch" aria-checked={d.encendida} style={{ padding: '10px 0' }} onClick={() => cambiar({ encendida: !d.encendida }, d.encendida ? 'Paradas.' : 'En marcha.')}><span>Fotos con IA en marcha<small>Apágalo para pararlas al momento</small></span><i className="dis-interruptor" aria-hidden="true"/></button>
              {aviso && <p className="ayuda" role="status">{aviso}</p>}
            </div>
            <div className="jar-cifras">
              <div><b>{d.fotos_mes}</b><span>fotos este mes, {d.fotos_hoy} hoy</span></div>
              <div><b>{Number(d.fotos_mes) ? `${(d.gasto_mes / d.fotos_mes * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} ¢` : '–'}</b><span>de dólar cuesta cada una, de media</span></div>
            </div>
            {d.grupos.length > 0 && <><h2>Quién las hace</h2><div className="dis-lista">{d.grupos.map((g) => <div key={g.grupo}><span>{GRUPOS[g.grupo]}<small>{fotos(g.fotos)} · {personas(g.personas)}</small></span><b>{dolares(g.coste)}</b></div>)}</div></>}
            {d.meses.length > 0 && <><h2>Por meses</h2><div className="dis-lista">{d.meses.map((m) => <div key={m.mes}><span>{MESES[m.mes - 1]}<small>{fotos(m.fotos)} · {personas(m.personas)}</small></span><b>{dolares(m.coste)}</b></div>)}</div></>}
            <h2>Cuándo se frena solo</h2>
            <div className="dis-lista"><div><span>50 %<small>Te llega un email</small></span></div><div><span>80 %<small>Foto más pequeña y una al mes fuera de Navarra</small></span></div><div><span>100 %<small>Solo quien ya ha comprado</small></span></div><div><span>150 %<small>Se para para todos hasta el día 1</small></span></div></div>
          </>}
        </div>
      </div>
    </Phone>
  );
}
