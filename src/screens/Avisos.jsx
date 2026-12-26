import { useEffect, useState } from 'react';
import { Phone } from '../components';
import { Icon } from '../icons';
import { apagarAvisos, encenderAvisos, estadoAvisos, probarAviso } from '../lib/avisos';

const Pasos = ({ de }) => <ol className="mp-pasos" style={{ marginTop: 14 }}>{de.map((t) => <li key={t}>{t}</li>)}</ol>;
const INSTALAR = ['Pulsa el botón de compartir del navegador: un cuadrado con una flecha hacia arriba.', 'Elige «Añadir a pantalla de inicio».', 'Abre Selva desde el icono nuevo y vuelve aquí.'];

/** Encender, probar y apagar, con el mismo código en la tarjeta de Mi Selva y en Ajustes. */
export function useAvisos() {
  const [estado, setEstado] = useState(null); const [ocupado, setOcupado] = useState(false); const [dicho, setDicho] = useState(''); const [fallo, setFallo] = useState('');
  useEffect(() => { let vivo = true; const mirar = () => estadoAvisos().then((e) => vivo && setEstado(e)); mirar(); document.addEventListener('visibilitychange', mirar); return () => { vivo = false; document.removeEventListener('visibilitychange', mirar); }; }, []);
  const hacer = (f) => async () => { if (ocupado) return; setOcupado(true); setDicho(''); setFallo(''); try { await f(); } catch (e) { console.error('[avisos]', e.message); setFallo(e.message); } finally { setOcupado(false); } };
  const probar = async () => { const { enviados } = await probarAviso(); if (!enviados) throw new Error('El aviso no ha salido. Apágalos, enciéndelos y prueba otra vez.'); setDicho('Enviado. Si sales de la app, lo verás llegar en unos segundos.'); };
  return { estado, ocupado, dicho, fallo, encender: hacer(async () => { const e = await encenderAvisos(); setEstado(e); if (e === 'encendidos') await probar().catch(() => setDicho('Avisos encendidos.')); }), apagar: hacer(async () => { await apagarAvisos(); setEstado(await estadoAvisos()); }), probar: hacer(probar) };
}

export default function Avisos({ onClose }) {
  const a = useAvisos();
  return (
    <Phone>
      <div className="dis">
        <div className="dis-cab"><button aria-label="Volver" onClick={onClose}><Icon.ArrowLeft size={22}/></button></div>
        <div className="dis-cuerpo mp">
          <h1>Notificaciones</h1><p className="ayuda">Te avisamos por la mañana, sobre las 9, si alguna planta te necesita. Una vez al día como mucho, y sin publicidad.</p>
          {(a.estado === 'encendidos' || a.estado === 'apagados') && <button className="dis-fila" style={{ marginTop: 18 }} role="switch" aria-checked={a.estado === 'encendidos'} disabled={a.ocupado} onClick={a.estado === 'encendidos' ? a.apagar : a.encender}><span>Avisos de mis plantas<small>{a.estado === 'encendidos' ? 'Encendidos en este móvil' : 'Apagados'}</small></span><i className="dis-interruptor" aria-hidden="true"/></button>}
          {a.estado === 'encendidos' && <button className="suave" style={{ marginTop: 10 }} disabled={a.ocupado} onClick={a.probar}>Enviarme uno de prueba</button>}
          {a.estado === 'instalar' && <><h2>Antes, pon Selva en tu pantalla de inicio</h2><p className="ayuda">En iPhone, los avisos solo llegan así.</p><Pasos de={INSTALAR}/></>}
          {a.estado === 'bloqueados' && <><h2>Están bloqueados en este móvil</h2><Pasos de={['Abre los Ajustes del móvil.', 'Entra en Notificaciones y busca Selva, o tu navegador.', 'Permite las notificaciones y vuelve aquí.']}/></>}
          {a.estado === 'no' && <p className="dis-aviso">Este navegador no admite avisos. Prueba con Safari en iPhone o con Chrome en Android.</p>}
          {a.dicho && <p className="mp-hecho" role="status" style={{ marginTop: 14 }}><span>{a.dicho}</span></p>}{a.fallo && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{a.fallo}</p>}
        </div>
      </div>
    </Phone>
  );
}
