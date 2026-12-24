import { useState, useEffect, useRef } from 'react';
import { Icon } from '../icons';
import { useCustomer } from '../context/CustomerContext';
import { isAdmin } from '../lib/admin';
import { prepararFoto } from '../lib/foto';
import { guardarDiseno, listarImagenes, pedirImagen, borrarImagen } from '../lib/disenos';
import { huella, IMAGENES_POR_DISENO, MAX_FOTOS } from '../lib/diseno';

/** Elegir hasta tres fotos. Se reducen en el móvil antes de enviarlas. */
export function useFotos(fotos, setFotos) {
  const [error, setError] = useState(''); const [leyendo, setLeyendo] = useState(false); const entrada = useRef();
  async function anadir(e) {
    const todas = [...(e.target.files || [])]; const elegidas = todas.slice(0, MAX_FOTOS - fotos.length); e.target.value = '';
    if (!elegidas.length) return;
    setError(''); setLeyendo(true);
    try {
      for (const f of elegidas) { const src = await prepararFoto(f, 1400, 950_000); setFotos((l) => [...l, src].slice(0, MAX_FOTOS)); }
      if (todas.length > elegidas.length) setError(`Caben ${MAX_FOTOS} fotos: nos quedamos con las primeras. Puedes quitar una y poner otra.`);
    } catch (err) { setError(err.message); }
    setLeyendo(false);
  }
  return { error, leyendo, abrir: () => entrada.current?.click(), campo: <input ref={entrada} type="file" accept="image/*" multiple onChange={anadir} style={{ display: 'none' }}/> };
}

/** La foto de antes sobre la de después: se arrastra para comparar. */
function AntesDespues({ antes, despues }) {
  const [x, setX] = useState(50); const caja = useRef();
  const mover = (e) => { const r = caja.current.getBoundingClientRect(); setX(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))); };
  return (
    <div className="vis-foto compara" ref={caja} role="slider" tabIndex={0} aria-label="Comparar antes y después" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(x)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); mover(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) mover(e); }}
      onKeyDown={(e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (d) { e.preventDefault(); setX((v) => Math.min(100, Math.max(0, v + d))); } }}>
      <img src={antes} alt="Tu espacio ahora" draggable={false}/>
      <img className="encima" src={despues} alt="Tu espacio con el diseño puesto" draggable={false} style={{ clipPath: `inset(0 0 0 ${x}%)` }}/>
      <span className="vis-raya" style={{ left: `${x}%` }}><i aria-hidden="true">‹ ›</i></span>
      <em style={{ left: 10, opacity: x > 18 ? 1 : 0 }}>Antes</em><em style={{ right: 10, opacity: x < 82 ? 1 : 0 }}>Después</em>
    </div>
  );
}

async function compartir(url, titulo) {
  try {
    const datos = await (await fetch(url)).blob();
    const file = new File([datos], `mi-espacio.${datos.type.split('/')[1] || 'png'}`, { type: datos.type });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: titulo }); else window.open(url, '_blank');
  } catch (e) { if (e.name !== 'AbortError') console.error('[vista] compartir:', e.message); }
}

/** «Así quedaría»: el diseño elegido puesto en las fotos del cliente. */
export default function Vista({ diseno, p, conLuz, fotos, setFotos }) {
  const { customer } = useCustomer();
  const [imagenes, setImagenes] = useState([]); const [enCurso, setEnCurso] = useState([]); const [errores, setErrores] = useState({});
  const [ver, setVer] = useState(0); const [quiereNoche, setNoche] = useState(false);
  const elegir = useFotos(fotos, setFotos);
  const noche = quiereNoche && conLuz; const version = huella(p); const sinLimite = isAdmin(customer);
  useEffect(() => { let vivo = true; setImagenes([]); listarImagenes(diseno.id).then((l) => { if (vivo) setImagenes(l); }); return () => { vivo = false; }; }, [diseno.id]);
  useEffect(() => { setErrores({}); }, [p.tipo, noche, version]);

  const clave = (i) => `${p.tipo}-${noche}-${version}-${i}`;
  const de = imagenes.filter((x) => x.url && x.propuesta === p.tipo && x.noche === noche); // de la más nueva a la más vieja
  const huecos = Math.max(fotos.length, ...de.map((x) => x.foto + 1), 0);
  const casillas = Array.from({ length: huecos }, (_, i) => ({ i, antes: fotos[i], img: de.find((x) => x.foto === i && x.huella === version) || de.find((x) => x.foto === i), creando: enCurso.includes(clave(i)), error: errores[i] })).filter((c) => c.antes || c.img);
  const c = casillas.find((x) => x.i === ver) || casillas[0];
  const faltan = casillas.filter((x) => x.antes && !x.creando && x.img?.huella !== version);
  const quedan = sinLimite ? Infinity : Math.max(0, IMAGENES_POR_DISENO - imagenes.length - enCurso.length);
  const van = faltan.slice(0, quedan); const creando = casillas.some((x) => x.creando); const vieja = c?.img && c.img.huella !== version;

  async function crear() {
    const lista = van.map((x) => ({ i: x.i, k: clave(x.i), foto: x.antes })); if (!lista.length) return;
    setErrores({}); setEnCurso((l) => [...l, ...lista.map((x) => x.k)]); setVer(lista[0].i);
    await guardarDiseno(diseno.id, diseno.resultado); // la imagen se hace con lo guardado
    await Promise.all(lista.map(async ({ i, k, foto }) => {
      try { const img = await pedirImagen({ diseno: diseno.id, propuesta: p.tipo, foto, indice: i, noche }); setImagenes((l) => [img, ...l]); }
      catch (e) { setErrores((x) => ({ ...x, [i]: e.message })); }
      setEnCurso((l) => l.filter((x) => x !== k));
    }));
  }
  async function borrar(img) {
    try { await borrarImagen(img.ruta); setImagenes((l) => l.map((x) => (x.id === img.id ? { ...x, url: null } : x))); } catch (e) { setErrores({ [img.foto]: e.message }); }
  }

  if (!casillas.length) {
    return <div className="vis">{elegir.campo}<button className="vis-anadir" disabled={elegir.leyendo} onClick={elegir.abrir}><Icon.Camera size={26}/><b>{elegir.leyendo ? 'Un momento…' : 'Míralo en tu espacio'}</b><span>Añade hasta {MAX_FOTOS} fotos y te enseño cómo quedaría</span></button>{elegir.error && <p className="dis-error" role="alert" style={{ marginTop: 10 }}>{elegir.error}</p>}</div>;
  }
  return (
    <div className="vis">
      {conLuz && <div className="dis-seg" style={{ marginBottom: 10 }}>{[[false, 'De día'], [true, 'Al anochecer']].map(([v, t]) => <button key={t} aria-pressed={noche === v} onClick={() => setNoche(v)}>{t}</button>)}</div>}
      {c.img && !c.creando && c.antes ? <AntesDespues antes={c.antes} despues={c.img.url}/>
        : <div className={`vis-foto${c.creando ? ' creando' : c.img ? '' : ' espera'}`}>
          <img src={c.creando ? c.antes : c.img?.url || c.antes} alt={c.img ? 'Tu espacio con el diseño puesto' : 'Tu espacio ahora'}/>
          {c.creando && <p role="status">Plantando en tu foto…<small>Unos 20 segundos</small></p>}
          {!c.creando && !c.img && van.length > 0 && <button className="principal" onClick={crear}>Ver cómo quedaría<small>{van.length === 1 ? 'en tu foto' : `en tus ${van.length} fotos`}</small></button>}
        </div>}
      {casillas.length > 1 && <div className="vis-tiras">{casillas.map((x) => <button key={x.i} aria-label={`Foto ${x.i + 1}`} aria-pressed={x.i === c.i} className={x.creando ? 'creando' : ''} onClick={() => setVer(x.i)}><img src={x.creando ? x.antes : x.img?.url || x.antes} alt=""/></button>)}</div>}
      {c.error && <p className="dis-error" role="alert" style={{ margin: '10px 0 0' }}>{c.error}</p>}
      {c.img && !c.creando && (
        <div className="vis-pie">
          <p>{vieja ? 'Has cambiado el diseño: esta imagen es de antes.' : 'Recreación orientativa hecha con inteligencia artificial. Puede variar algo en medidas y cantidades: lo que vale es la lista.'}</p>
          <button aria-label="Compartir la imagen" onClick={() => compartir(c.img.url, p.titulo)}><Icon.Share size={19}/></button>
          <button aria-label="Borrar la imagen" onClick={() => borrar(c.img)}><Icon.Close size={17}/></button>
        </div>
      )}
      {c.img && !creando && van.length > 0 && <button className="suave" onClick={crear}>{faltan.some((x) => x.img) ? `Actualizar ${van.length === 1 ? 'la imagen' : `las ${van.length} imágenes`}` : `Crear ${van.length === 1 ? 'la que falta' : `las ${van.length} que faltan`}`}{Number.isFinite(quedan) ? ` · te quedan ${quedan}` : ''}</button>}
      {!van.length && faltan.length > 0 && !creando && <p className="ayuda">Este diseño ya tiene sus {IMAGENES_POR_DISENO} imágenes.</p>}
      {!fotos.length && vieja && <><button className="suave" disabled={elegir.leyendo} onClick={elegir.abrir}>Añadir mis fotos para actualizarla</button>{elegir.campo}</>}
    </div>
  );
}
