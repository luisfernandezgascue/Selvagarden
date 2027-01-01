import { useState } from 'react';
import { Icon } from '../icons';
import { useCustomer } from '../context/CustomerContext';
import { diaTexto, enMadrid } from '../lib/jardineria';
import { CONDICIONES_PRESUPUESTO, ESTADOS_PRESUPUESTO, baseLinea, caducado } from '../lib/proyectos';
import { pedirServicio } from '../lib/servicios-datos';
import { euros } from '../lib/precio';

const hoy = () => enMadrid(Date.now()).dia; const num = (n) => String(n).replace('.', ',');
/** La pestaña se abre en el mismo toque y luego se le da la dirección: si no, el iPhone la bloquea. */
export async function abrirFactura(id) { const v = window.open('', '_blank'); try { const { url } = await pedirServicio('factura_ver', { id }); if (v) v.location = url; else window.location.assign(url); } catch (e) { v?.close(); throw e; } }

/** El presupuesto tal como lo recibe el cliente. Lo usa también la oficina para repasarlo. */
export function Hoja({ d }) {
  return <><div className="dis-lista py-hoja">{d.lineas.map((l, i) => <div key={i}><span>{l.texto}<small>{num(l.cantidad)} {l.unidad} × {euros(l.precio)}</small></span><b>{euros(baseLinea(l))}</b></div>)}
    <div><span>Base</span><span>{euros(d.base)}</span></div>{d.ivas.map((x) => <div key={x.tipo}><span>IVA {x.tipo} %</span><span>{euros(x.cuota)}</span></div>)}<div><b>Total</b><b>{euros(d.total)}</b></div>{d.descuento > 0 && <><div><span>Visita ya pagada</span><span>−{euros(d.descuento)}</span></div><div><b>A pagar</b><b>{euros(d.pagar)}</b></div></>}</div>{d.nota && <p className="jn-texto" style={{ whiteSpace: 'pre-wrap' }}>{d.nota}</p>}</>;
}

/** Arriba del todo lo que espera respuesta; las facturas, a un toque. */
export function FilasProyecto({ proyectos, abrir, fallo }) {
  const pres = proyectos.flatMap((p) => p.presupuestos); const facturas = proyectos.flatMap((p) => p.facturas); if (!pres.length && !facturas.length) return null; const dia = hoy();
  return <><h2>Presupuestos y facturas</h2><div style={{ marginTop: 10 }}>
    {pres.map((q) => <button key={q.id} className="jn-cita" onClick={() => abrir(q.id)}><span><b>{q.documento.nombre}</b><small>Presupuesto {q.documento.numero}</small><em className={q.estado === 'enviado' && !caducado(q, dia) ? 'e-solicitado' : q.estado === 'aceptado' ? '' : 'e-cancelado'}>{caducado(q, dia) ? 'Caducado' : q.estado === 'enviado' ? 'Por responder' : ESTADOS_PRESUPUESTO[q.estado]}</em></span><span className="p">{euros(q.documento.pagar)}</span><Icon.Chevron size={16}/></button>)}
    {facturas.map((f) => <button key={f.id} className="jn-cita" onClick={() => abrirFactura(f.id).catch((e) => fallo(e.message))}><span><b>Factura {f.numero}</b><small>{diaTexto(f.fecha, { day: 'numeric', month: 'long', year: 'numeric' })}</small><em className={f.pagada_el ? '' : 'e-solicitado'}>{f.pagada_el ? 'Pagada' : 'Sin pagar'}</em></span><span className="p">{euros(f.total)}</span><Icon.Chevron size={16}/></button>)}</div></>;
}

export function PresupuestoCliente({ q, recargar, volver }) {
  const { customer } = useCustomer(); const d = q.documento; const [acepta, setAcepta] = useState(false); const [nombre, setNombre] = useState(customer?.nombre || ''); const [no, setNo] = useState(false); const [motivo, setMotivo] = useState(''); const [ocupado, setOcupado] = useState(false); const [error, setError] = useState(''); const viejo = caducado(q, hoy()); const pendiente = q.estado === 'enviado' && !viejo;
  async function decidir(decision) { setOcupado(true); setError(''); try { await pedirServicio('presupuesto_decidir', { id: q.id, decision, nombre, motivo, condiciones: acepta }); await recargar(); } catch (e) { setError(e.message); } setOcupado(false); }
  return <div className="dis"><div className="dis-cab"><button aria-label="Volver" onClick={volver}><Icon.ArrowLeft size={22}/></button><span style={{ flex: 1 }}/></div><div className="dis-cuerpo">
    <h1>{{ enviado: viejo ? 'Presupuesto caducado' : 'Tu presupuesto', aceptado: 'Presupuesto aceptado', rechazado: 'Presupuesto no aceptado' }[q.estado]}</h1><p className="ayuda">{d.nombre}. {d.numero}{pendiente && `, válido hasta el ${diaTexto(q.vence)}`}</p>
    {q.estado === 'aceptado' && <p className="jn-texto" role="status">Te avisamos con el día en que vamos.</p>}{viejo && <p className="jn-texto">Escríbenos y te mandamos otro.</p>}<div style={{ height: 16 }}/><Hoja d={d}/>
    <h2>Condiciones</h2><ul className="jn-lista">{CONDICIONES_PRESUPUESTO.map((c) => <li key={c}>{c}</li>)}</ul>
    {pendiente && (no ? <div className="jn-aviso"><label className="jn-campo" style={{ marginTop: 0 }}>¿Qué no te encaja? <small>(si quieres)</small><textarea rows={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)}/></label><button className="principal" disabled={ocupado} onClick={() => decidir('no')}>No lo quiero</button><button className="suave" onClick={() => setNo(false)}>Volver</button></div> : <>
      <label className="jn-casilla"><input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)}/><span>Acepto el presupuesto y las condiciones</span></label><label className="jn-campo">Tu nombre<input type="text" autoComplete="name" maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)}/></label>
      <button className="principal" style={{ marginTop: 18 }} disabled={!acepta || nombre.trim().length < 2 || ocupado} onClick={() => decidir('acepta')}>Aceptar por {euros(d.pagar)}</button><button className="suave" onClick={() => setNo(true)}>No lo quiero</button></>)}
    {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
  </div></div>;
}
