import { useState, useEffect, useMemo, useRef } from 'react';
import { Phone, CartBar } from '../components';
import { Icon } from '../icons';
import { useCustomer } from '../context/CustomerContext';
import { euros } from '../lib/precio';
import { nombreProducto, detalleProducto } from '../lib/producto';
import { fotoProducto, siFalla, esOrientativa } from '../lib/foto-producto';
import { cargarCatalogoDiseno, listarDisenos, guardarDiseno, pedirDiseno } from '../lib/disenos';
import {
  PREGUNTAS, PROPUESTAS, ZONAS, ESTILOS, SUELOS, MAX_FOTOS, nombreConjunto, validarRespuestas, resumirRespuestas, superficie,
  especiesPosibles, estilosDisponibles, macetasSustituidas, elegirMaceta, recipientesPosibles, cambiarRecipiente, elegirRiego, luces, sanearPropuesta, calcular, avisos, cuantasMacetas, maxMacetas,
} from '../lib/diseno';
import Plano, { colorGrupo } from './Plano';
import Vista, { useFotos } from './Vista';

const BORRADOR = 'selva_diseno_borrador';
const VACIO = { medidas: { largo: 4, fondo: 2 }, lugar: {}, sol: { sombra: 'nada' } };
const leerBorrador = () => { try { return JSON.parse(localStorage.getItem(BORRADOR)); } catch { return null; } };
const guardarBorrador = (d) => { try { if (d) localStorage.setItem(BORRADOR, JSON.stringify(d)); else localStorage.removeItem(BORRADOR); } catch { /* sin espacio */ } };

const contestada = (id, r) => {
  switch (id) {
    case 'lugar': return !!r.lugar?.invierno && !!r.lugar?.municipio?.trim();
    case 'medidas': return r.medidas?.largo >= 0.5 && r.medidas?.fondo >= 0.5 && r.medidas.largo <= 60 && r.medidas.fondo <= 60;
    case 'sol': return !!r.sol?.mira;
    case 'fotos': return true;
    default: return Array.isArray(r[id]) ? r[id].length > 0 : !!r[id];
  }
};

function Opcion({ o, puesta, varias, onClick }) {
  return <button type="button" className={`dis-op ${varias ? 'varias' : ''}`} aria-pressed={puesta} onClick={onClick}><i aria-hidden="true">{o.e}</i>{o.t}</button>;
}

function Medida({ texto, sub, valor, onChange }) {
  const pon = (n) => onChange(Math.min(60, Math.max(0.5, Math.round(n * 10) / 10)));
  const [escrito, setEscrito] = useState(null);
  return (
    <div className="dis-medida">
      <span>{texto}<small>{sub}</small></span>
      <div className="dis-paso">
        <button type="button" aria-label={`Menos ${texto}`} onClick={() => pon(valor - 0.5)}>−</button>
        <input inputMode="decimal" aria-label={`${texto} en metros`} value={escrito ?? String(valor).replace('.', ',')}
          onChange={(e) => { setEscrito(e.target.value); const n = Number(e.target.value.replace(',', '.')); if (n >= 0.5 && n <= 60) onChange(Math.round(n * 10) / 10); }}
          onFocus={(e) => e.target.select()} onBlur={() => setEscrito(null)}/>
        <button type="button" aria-label={`Más ${texto}`} onClick={() => pon(valor + 0.5)}>+</button>
      </div>
    </div>
  );
}

function Pregunta({ q, r, cambiar, fotos, setFotos, onAuto }) {
  const elegir = useFotos(fotos, setFotos);
  const marcar = (v, sola) => {
    const ya = r[q.id] || [];
    if (ya.includes(v)) return cambiar({ [q.id]: ya.filter((x) => x !== v) });
    const solas = q.opciones.filter((o) => o.sola).map((o) => o.v);
    return cambiar({ [q.id]: sola ? [v] : [...ya.filter((x) => !solas.includes(x)), v] });
  };
  return (
    <>
      <h1>{q.titulo}</h1>
      {q.ayuda && <p className="ayuda">{q.ayuda}</p>}

      {q.id === 'lugar' && <><label htmlFor="municipio">Municipio</label><input id="municipio" type="text" autoComplete="address-level2" maxLength={60} placeholder="Por ejemplo, Zaragoza" value={r.lugar?.municipio || ''} onChange={(e) => cambiar({ lugar: { ...r.lugar, municipio: e.target.value } })}/><label>¿Cómo son los inviernos?</label></>}
      {q.id === 'medidas' && <>
        <Plano respuestas={{ ...r, uso: [] }}/>
        <Medida texto="Largo" sub="Lo que mide la pared de la casa" valor={r.medidas.largo} onChange={(largo) => cambiar({ medidas: { ...r.medidas, largo } })}/>
        <Medida texto="Fondo" sub="Desde la casa hacia fuera" valor={r.medidas.fondo} onChange={(fondo) => cambiar({ medidas: { ...r.medidas, fondo } })}/>
        <p className="ayuda" aria-live="polite">Son {String(superficie(r)).replace('.', ',')} m².</p>
      </>}

      {q.opciones && (
        <div className={`dis-ops ${q.id === 'espacio' || q.id === 'base' ? 'dos' : ''}`} style={q.id === 'lugar' ? { marginTop: 0 } : undefined}>
          {q.opciones.map((o) => {
            const puesta = q.varias ? (r[q.id] || []).includes(o.v) : q.id === 'lugar' ? r.lugar?.invierno === o.v : q.id === 'sol' ? r.sol?.mira === o.v : r[q.id] === o.v;
            const poner = () => {
              if (q.varias) return marcar(o.v, o.sola);
              if (q.id === 'lugar') return cambiar({ lugar: { ...r.lugar, invierno: o.v } });
              if (q.id === 'sol') return cambiar({ sol: { ...r.sol, mira: o.v } });
              cambiar({ [q.id]: o.v }); return onAuto();
            };
            return <Opcion key={o.v} o={o} puesta={puesta} varias={q.varias} onClick={poner}/>;
          })}
        </div>
      )}
      {q.id === 'sol' && <><label>¿Hay edificios, toldos o árboles delante?</label><div className="dis-seg">{q.sombras.map((s) => <button type="button" key={s.v} aria-pressed={(r.sol?.sombra || 'nada') === s.v} onClick={() => cambiar({ sol: { ...r.sol, sombra: s.v } })}>{s.t}</button>)}</div></>}

      {q.id === 'fotos' && <>
        <div className={`dis-fotos${fotos.length ? '' : ' vacio'}`}>
          {fotos.map((f, i) => <div key={i}><img src={f} alt={`Foto ${i + 1} de tu espacio`}/><button type="button" className="quitar" aria-label={`Quitar la foto ${i + 1}`} onClick={() => setFotos((l) => l.filter((_, k) => k !== i))}><Icon.Close size={14}/></button></div>)}
          {fotos.length < MAX_FOTOS && <button type="button" className="poner" disabled={elegir.leyendo} onClick={elegir.abrir}><Icon.Camera size={24}/>{elegir.leyendo ? 'Un momento…' : fotos.length ? `Añadir otra (${fotos.length} de ${MAX_FOTOS})` : 'Añadir fotos de tu espacio'}</button>}
        </div>
        {elegir.campo}
        {elegir.error && <p className="dis-error" role="alert" style={{ marginTop: 12 }}>{elegir.error}</p>}
        <p className="ayuda">{fotos.length >= MAX_FOTOS ? `Ya están las ${MAX_FOTOS}. Quita una si quieres cambiarla.` : 'Mejor una general desde la puerta, otra desde el fondo y las esquinas.'}</p>
        <label htmlFor="notas">¿Algo que quieras conservar o que no soportes?</label>
        <textarea id="notas" rows={3} maxLength={300} placeholder="Por ejemplo: la mesa se queda, y nada de geranios" value={r.notas || ''} onChange={(e) => cambiar({ notas: e.target.value })}/>
      </>}
    </>
  );
}

/** Miniatura del producto: al tocarla se ve en grande. */
function Mini({ producto, onVer }) {
  return <button type="button" className="dis-mini" aria-label={`Ver ${nombreProducto(producto)} en grande`} onClick={(e) => { e.stopPropagation(); onVer(producto); }}><img src={fotoProducto(producto)} alt="" loading="lazy" onError={siFalla(producto)}/></button>;
}

function VerProducto({ producto: x, onCerrar }) {
  return (
    <div className="dis-hoja" style={{ zIndex: 210 }} onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label={nombreProducto(x)} onClick={(e) => e.stopPropagation()}>
        <img className="dis-grande" src={fotoProducto(x)} alt={nombreProducto(x)} onError={siFalla(x)}/>
        <h2 style={{ margin: '14px 0 2px' }}>{nombreProducto(x)}</h2>
        <p className="ayuda" style={{ marginTop: 0 }}>{[detalleProducto(x), x.largo_cm && x.ancho_cm ? `${x.largo_cm} × ${x.ancho_cm} × ${x.alto_cm} cm` : null, euros(x.precio_venta)].filter(Boolean).join(' · ')}</p>
        {x.descripcion && <p className="ayuda">{x.descripcion}</p>}
        {(!x.imagen_url || esOrientativa(x)) && <p className="ayuda" style={{ fontSize: 13 }}>{x.imagen_url ? 'Foto orientativa.' : 'Es un dibujo: la foto está pendiente.'}</p>}
        <button className="principal" style={{ marginTop: 16 }} onClick={onCerrar}>Volver al diseño</button>
      </div>
    </div>
  );
}

function Resultado({ diseno, catalogo, onCambio, fotos, setFotos }) {
  const { addToCart, discount } = useCustomer();
  const [k, setK] = useState(0); const [cambiando, setCambiando] = useState(null); const [recipiente, setRecipiente] = useState(null); const [grande, setGrande] = useState(null); const [anadido, setAnadido] = useState(false); const arriba = useRef();
  const { especies, productos } = catalogo; const r = diseno.respuestas; const { propuestas, entendido } = diseno.resultado;
  const cuentas = useMemo(() => propuestas.map((p) => calcular(p, productos, especies)), [propuestas, productos, especies]);
  const posibles = useMemo(() => especiesPosibles(r, especies, productos), [r, especies, productos]);
  const p = propuestas[k]; const c = cuentas[k]; const pagar = (n) => Math.round(n * (100 - discount) + 1e-6) / 100; // mismo redondeo que el carrito
  const especie = (s) => especies.find((e) => e.slug === s);
  const riego = elegirRiego(p, productos); const luz = luces(p, productos); const precio = (l) => l.reduce((n, x) => n + x.producto.precio_venta * x.unidades, 0);
  const lleno = cuantasMacetas(p) >= maxMacetas(r);

  const poner = (nueva) => { setAnadido(false); onCambio({ ...diseno.resultado, propuestas: propuestas.map((x, i) => (i === k ? nueva : x)) }); };
  const repetir = (i, n) => poner({ ...p, conjuntos: n < 1 ? p.conjuntos.filter((_, j) => j !== i) : p.conjuntos.map((x, j) => (j === i ? { ...x, repeticiones: n } : x)) });
  function cambiarPlanta(nueva) {
    const { i, vieja } = cambiando;
    const conjuntos = p.conjuntos.map((x, j) => (j === i ? { ...x, motivo: '', plantas: x.plantas.map((y) => (y.especie === vieja ? { ...y, especie: nueva } : y)) } : x));
    poner({ ...sanearPropuesta({ ...p, conjuntos }, r, posibles, productos), riego: p.riego, luz: p.luz, suelo: p.suelo, minutos: p.minutos });
    setCambiando(null);
  }
  const sustituidas = macetasSustituidas(p, productos);
  const estilos = estilosDisponibles(productos).filter((e) => e === p.estilo || p.conjuntos.some((x) => elegirMaceta(productos, e, x.tamano)?.estilo === e)); // solo los que cambian algo
  const opciones = recipiente === null ? [] : recipientesPosibles(r, productos).map((o) => ({ ...o, nuevo: cambiarRecipiente(p.conjuntos[recipiente], o, especies) })).filter((o) => o.nuevo);
  function todoAlCarrito() { for (const l of c.lineas) addToCart(l.producto, l.unidades); setAnadido(true); }

  return (
    <>
      <div className="dis-tabs" role="tablist" aria-label="Tus tres propuestas">
        {propuestas.map((x, i) => <button key={x.tipo} role="tab" aria-selected={i === k} onClick={() => { setK(i); setAnadido(false); arriba.current?.scrollTo({ top: 0 }); }}>{PROPUESTAS[x.tipo]}<small>{euros(pagar(cuentas[i].total))}</small></button>)}
      </div>
      <div className="dis-cuerpo" ref={arriba} style={{ paddingTop: 4 }} role="tabpanel">
        <h1>{p.titulo}</h1>
        <p className="ayuda">{p.idea}</p>
        <Vista diseno={diseno} p={p} conLuz={!!p.luz && luz.length > 0} fotos={fotos} setFotos={setFotos}/>
        <Plano respuestas={r} propuesta={p}/>
        {k === 0 && entendido && <p className="ayuda">{entendido}</p>}

        <h2>Tus plantas</h2>
        {estilos.length > 1 && p.conjuntos.some((x) => x.tamano !== 'tierra') && <div className="dis-seg" style={{ marginBottom: 12 }}>{estilos.map((e) => <button key={e} aria-pressed={p.estilo === e} onClick={() => poner({ ...p, estilo: e, conjuntos: p.conjuntos.map(({ estilo, ...x }) => x) })}>{ESTILOS[e]}</button>)}</div>}
        {sustituidas.length > 0 && <p className="ayuda" style={{ margin: '-2px 0 12px' }}>En «{ESTILOS[p.estilo].toLowerCase()}» no tenemos todas las medidas. Va en otra: {sustituidas.join(' y ')}.</p>}
        {p.conjuntos.map((x, i) => (
          <section className="dis-conj" key={i}>
            <header>
              <div className="dis-num" style={{ background: colorGrupo(i) }}>{i + 1}</div>
              {x.tamano === 'tierra' ? <div>{nombreConjunto(x.tamano)}<small>{ZONAS[x.zona]}</small></div>
                : <button className="dis-recipiente" aria-label={`Cambiar ${nombreConjunto(x.tamano).toLowerCase()} del grupo ${i + 1}`} onClick={() => setRecipiente(i)}><b>{nombreConjunto(x.tamano)}<Icon.Chevron size={12}/></b><small>{ZONAS[x.zona]}</small></button>}
              <div className="dis-paso">
                <button aria-label={`Una menos del grupo ${i + 1}`} disabled={p.conjuntos.length === 1 && x.repeticiones === 1} onClick={() => repetir(i, x.repeticiones - 1)}>−</button>
                <output aria-live="polite">{x.repeticiones}</output>
                <button aria-label={`Una más del grupo ${i + 1}`} disabled={lleno} onClick={() => repetir(i, x.repeticiones + 1)}>+</button>
              </div>
            </header>
            {x.plantas.map((y) => <button className="dis-planta" key={y.especie} onClick={() => setCambiando({ i, vieja: y.especie })}><span>{y.unidades > 1 ? `${y.unidades} × ` : ''}{especie(y.especie)?.nombre || y.especie}{!posibles.find((e) => e.slug === y.especie)?.disponible && <small>Aún no la tenemos en tienda</small>}</span><em>Cambiar</em></button>)}
            {x.motivo && <p className="motivo">{x.motivo}</p>}
          </section>
        ))}
        {r.agua === 'si' && riego && <button className="dis-fila" role="switch" aria-checked={!!p.riego} onClick={() => poner({ ...p, riego: !p.riego })}><span>Riego por goteo<small>{euros(precio([riego]))} · se conecta al grifo</small></span><span className="dis-interruptor"/></button>}
        {luz.length > 0 && <button className="dis-fila" role="switch" aria-checked={!!p.luz} onClick={() => poner({ ...p, luz: !p.luz })}><span>Luz en las jardineras<small>{euros(precio(luz))} · tira led cálida y transformador</small></span><span className="dis-interruptor"/></button>}
        {p.suelo && <div className="dis-fila"><span>{SUELOS[p.suelo.tipo]}<small>Unos {p.suelo.m2} m²</small></span><button onClick={() => poner({ ...p, suelo: null })} style={{ background: 'none', border: 'none', color: 'var(--c-green-dark)', fontWeight: 600, fontSize: 14, minHeight: 44 }}>Quitar</button></div>}
        {avisos(p, r, c).map((a) => <p className="dis-aviso" key={a}>{a}</p>)}

        <h2>Lo que necesitas</h2>
        <div className="dis-lista">
          {c.lineas.map((l, i) => (
            <div key={l.producto.id} style={{ flexWrap: 'wrap', alignItems: 'center' }}>
              {l.grupo !== c.lineas[i - 1]?.grupo && <h3 style={{ width: '100%', padding: 0 }}>{l.grupo}</h3>}
              <Mini producto={l.producto} onVer={setGrande}/>
              <span style={{ flex: 1 }}>{l.unidades} × {nombreProducto(l.producto)}{detalleProducto(l.producto) && <small>{detalleProducto(l.producto)}</small>}</span><b>{euros(l.producto.precio_venta * l.unidades)}</b>
            </div>
          ))}
          {discount > 0 && <div><span>Tu descuento de socio, {discount}%</span><b>−{euros(c.total * discount / 100)}</b></div>}
          <div className="total"><span>Total</span><b>{euros(pagar(c.total))}</b></div>
        </div>
        {(c.faltan.length > 0 || c.aparte.length > 0) && <p className="dis-aviso">No está en el precio: {[...c.aparte.map((x) => `${x.nombre.toLowerCase()} para ${x.m2} m²`), ...c.faltan.map((x) => `${x.unidades} × ${x.nombre.toLowerCase()}`)].join(', ')}. Todavía no lo tenemos en el catálogo; pregúntanos y te lo buscamos.</p>}

        {p.cuidados.length > 0 && <><h2>Cómo cuidarlo</h2><p className="ayuda" style={{ marginTop: 0 }}>Unos {p.minutos} minutos a la semana.</p><ul style={{ paddingLeft: 20, marginTop: 8, fontSize: 15, lineHeight: 1.5, color: 'var(--c-gray)' }}>{p.cuidados.map((x) => <li key={x} style={{ marginBottom: 6 }}>{x}</li>)}</ul></>}
        <p className="ayuda" style={{ fontSize: 13, marginTop: 22 }}>Propuesta orientativa hecha con inteligencia artificial. El precio es el de hoy, sin transporte ni montaje. Tus cambios se guardan solos.</p>
      </div>
      {anadido ? <CartBar/> : <div className="dis-pie"><button className="principal" onClick={todoAlCarrito}>Añadir todo · {euros(pagar(c.total))}</button></div>}

      {grande && <VerProducto producto={grande} onCerrar={() => setGrande(null)}/>}

      {recipiente !== null && (
        <div className="dis-hoja" onClick={() => setRecipiente(null)}>
          <div role="dialog" aria-modal="true" aria-label="Cambiar recipiente" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>¿Dónde las plantamos?</h2>
            {opciones.map((o, i) => { const actual = o.tamano === p.conjuntos[recipiente].tamano && o.estilo === (p.conjuntos[recipiente].estilo || p.estilo); return (
              <div key={`${o.tamano}${o.estilo}`}>
                {o.tamano !== opciones[i - 1]?.tamano && <h3 className="dis-grupo">{nombreConjunto(o.tamano)}</h3>}
                <div className="dis-con-mini"><Mini producto={o.producto} onVer={setGrande}/><button className="dis-planta" aria-pressed={actual} style={{ background: actual ? 'var(--c-green-light)' : '#fff' }} onClick={() => { poner({ ...p, conjuntos: p.conjuntos.map((x, j) => (j === recipiente ? o.nuevo : x)) }); setRecipiente(null); }}>
                  <span>{nombreProducto(o.producto)}<small style={{ color: 'var(--c-gray)' }}>{[detalleProducto(o.producto), o.producto.admite_luz && 'admite luz'].filter(Boolean).join(' · ')}</small></span><em>{euros(o.producto.precio_venta)}</em>
                </button></div>
              </div>); })}
            <button className="suave" style={{ marginTop: 10 }} onClick={() => setRecipiente(null)}>Dejarlo como está</button>
          </div>
        </div>
      )}

      {cambiando && (
        <div className="dis-hoja" onClick={() => setCambiando(null)}>
          <div role="dialog" aria-modal="true" aria-label="Cambiar planta" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>Cambiar {especie(cambiando.vieja)?.nombre.toLowerCase()} por…</h2>
            {posibles.filter((e) => !p.conjuntos[cambiando.i].plantas.some((y) => y.especie === e.slug)).map((e) => <button className="dis-planta" style={{ background: '#fff' }} key={e.slug} onClick={() => cambiarPlanta(e.slug)}><span>{e.nombre}{e.nota && <small style={{ color: 'var(--c-gray)' }}>{e.nota}</small>}{!e.disponible && <small>Aún no la tenemos en tienda</small>}</span>{e.disponible && <em>{euros(e.desde)}</em>}</button>)}
            <button className="suave" style={{ marginTop: 10 }} onClick={() => setCambiando(null)}>Dejarla como está</button>
          </div>
        </div>
      )}
    </>
  );
}

const PENSANDO = ['Mirando la luz y el clima de tu zona…', 'Eligiendo plantas que aguanten ahí…', 'Combinando macetas y alturas…', 'Haciendo las cuentas…', 'Dando los últimos toques…'];

export default function Disena({ onClose }) {
  const { customer } = useCustomer();
  const [borrador, setBorrador] = useState(leerBorrador);
  const [fase, setFase] = useState('inicio'); // inicio | preguntas | repaso | pensando | resultado
  const [paso, setPaso] = useState(0);
  const [aRepaso, setARepaso] = useState(false);
  const [r, setR] = useState({ ...VACIO, ...borrador?.r });
  const [fotos, setFotos] = useState([]);
  const [guardados, setGuardados] = useState([]);
  const [catalogo, setCatalogo] = useState(null);
  const [diseno, setDiseno] = useState(null);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState(0);
  const pendiente = useRef(null);

  useEffect(() => { cargarCatalogoDiseno().then(setCatalogo).catch((e) => { console.error('[disena]', e.message); setError('No hemos podido cargar el catálogo. Revisa la conexión y vuelve a entrar.'); }); }, []);
  useEffect(() => { listarDisenos(customer?.id).then(setGuardados); }, [customer?.id]);
  useEffect(() => { if (fase === 'preguntas' || fase === 'repaso') guardarBorrador({ r, paso }); }, [r, paso, fase]);
  useEffect(() => { if (fase !== 'pensando') return undefined; setMensaje(0); const t = setInterval(() => setMensaje((n) => Math.min(n + 1, PENSANDO.length - 1)), 6000); return () => clearInterval(t); }, [fase]);

  const q = PREGUNTAS[paso]; const cambiar = (x) => setR((y) => ({ ...y, ...x }));
  const irA = (n) => { setPaso(n); setFase('preguntas'); };
  const seguir = () => { if (aRepaso || paso === PREGUNTAS.length - 1) { setARepaso(false); setFase('repaso'); } else setPaso(paso + 1); };
  const atras = () => {
    if (fase === 'preguntas') { if (aRepaso) { setARepaso(false); setFase('repaso'); } else if (paso > 0) setPaso(paso - 1); else setFase('inicio'); }
    else if (fase === 'repaso') irA(PREGUNTAS.length - 1);
    else if (fase === 'resultado') { setDiseno(null); listarDisenos(customer?.id).then(setGuardados); setFase('inicio'); }
    else onClose();
  };
  const nuevo = () => { setR(VACIO); setFotos([]); setARepaso(false); irA(0); };

  async function disenar() {
    setError('');
    let limpio; try { limpio = validarRespuestas(r); } catch (e) { setError(e.message); return; }
    setFase('pensando');
    try { const d = await pedirDiseno(limpio, fotos); setDiseno(d); guardarBorrador(null); setBorrador(null); setFase('resultado'); } catch (e) { setError(e.message); setFase('repaso'); }
  }
  function cambiarResultado(resultado) {
    setDiseno((d) => ({ ...d, resultado }));
    clearTimeout(pendiente.current); pendiente.current = setTimeout(() => guardarDiseno(diseno.id, resultado), 900);
  }

  const resumen = resumirRespuestas(r);
  return (
    <Phone>
      <div className="dis">
        {fase !== 'pensando' && (
          <div className="dis-cab">
            <button aria-label="Volver" onClick={atras}><Icon.ArrowLeft size={22}/></button>
            {fase === 'preguntas' ? <><div className="barra"><div style={{ width: `${((paso + 1) / PREGUNTAS.length) * 100}%` }}/></div><small>{paso + 1} de {PREGUNTAS.length}</small></> : <span style={{ flex: 1 }}/>}
            {fase !== 'inicio' && <button aria-label="Cerrar" onClick={onClose}><Icon.Close size={20}/></button>}
          </div>
        )}

        {fase === 'inicio' && <>
          <div className="dis-cuerpo">
            <h1 style={{ fontSize: 40 }}>Diseña tu espacio</h1>
            <p className="ayuda" style={{ fontSize: 17 }}>Contesta unas preguntas sobre tu terraza, balcón, patio o jardín y añade hasta 3 fotos. Te damos tres propuestas con plantas que aguantan ahí, lo que cuesta cada una y cómo quedaría en tus fotos.</p>
            {error && <p className="dis-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
            {guardados.length > 0 && <><h2>Tus diseños</h2>{guardados.map((d) => { const s = resumirRespuestas(d.respuestas); return <button className="dis-guardado" key={d.id} disabled={!catalogo} onClick={() => { setFotos([]); setDiseno(d); setFase('resultado'); }}><span style={{ flex: 1 }}>{s.espacio} de {s.medidas}<small>{[d.respuestas.lugar.municipio, new Date(d.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })].filter(Boolean).join(' · ')}</small></span><Icon.Chevron size={16}/></button>; })}</>}
            {!guardados.length && <Plano respuestas={{ medidas: { largo: 6, fondo: 3.4 }, uso: ['comer'], sol: { mira: 'este' } }}
              propuesta={{ conjuntos: [{ zona: 'esquinas', tamano: 'grande', repeticiones: 2, plantas: [{ especie: 'a' }] }, { zona: 'borde', tamano: 'mediana', repeticiones: 4, plantas: [{ especie: 'b' }] }, { zona: 'casa', tamano: 'mediana', repeticiones: 2, plantas: [{ especie: 'c' }] }] }}/>}
          </div>
          <div className="dis-pie">
            {borrador?.paso > 0
              ? <><button className="principal" onClick={() => irA(Math.min(borrador.paso, PREGUNTAS.length - 1))}>Seguir donde lo dejé</button><button className="suave" onClick={nuevo}>Empezar de cero</button></>
              : <button className="principal" onClick={nuevo}>{guardados.length ? 'Hacer otro diseño' : 'Empezar'}</button>}
          </div>
        </>}

        {fase === 'preguntas' && <>
          <div className="dis-cuerpo entra" key={q.id}>
            <Pregunta q={q} r={r} cambiar={cambiar} fotos={fotos} setFotos={setFotos} onAuto={() => setTimeout(seguir, 230)}/>
          </div>
          <div className="dis-pie"><button className="principal" disabled={!contestada(q.id, r)} onClick={seguir}>{q.id === 'fotos' && !fotos.length && !r.notas ? 'Seguir sin fotos' : 'Seguir'}</button></div>
        </>}

        {fase === 'repaso' && <>
          <div className="dis-cuerpo entra">
            <h1>¿Lo he entendido bien?</h1>
            <p className="ayuda">Toca lo que quieras cambiar.</p>
            <div className="dis-repaso">{PREGUNTAS.map((x, i) => <button key={x.id} onClick={() => { setARepaso(true); irA(i); }}><span>{x.corto}</span><b>{x.id === 'fotos' ? [fotos.length ? `${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'}` : 'Sin fotos', r.notas].filter(Boolean).join(' · ') : resumen[x.id] || 'Falta'}</b><em>Cambiar</em></button>)}</div>
          </div>
          <div className="dis-pie">
            {error && <p className="dis-error" role="alert">{error}</p>}
            <button className="principal" disabled={!PREGUNTAS.every((x) => contestada(x.id, r)) || !catalogo} onClick={disenar}>Ver mis tres propuestas</button>
          </div>
        </>}

        {fase === 'pensando' && <div className="dis-pensando" role="status"><i aria-hidden="true">🌱</i><h1>{PENSANDO[mensaje]}</h1><p className="ayuda">Suele tardar menos de un minuto. No cierres la app.</p></div>}
        {fase === 'resultado' && diseno && catalogo && <Resultado diseno={diseno} catalogo={catalogo} onCambio={cambiarResultado} fotos={fotos} setFotos={setFotos}/>}
      </div>
    </Phone>
  );
}
