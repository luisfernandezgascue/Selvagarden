import { useState, useEffect, useRef } from 'react';
import { Icon } from '../icons';
import { useCustomer } from '../context/CustomerContext';
import { isAdmin } from '../lib/admin';
import { prepararFoto } from '../lib/foto';
import { guardarDiseno, listarImagenes, pedirImagenes, borrarImagen } from '../lib/disenos';
import { huella, IMAGENES_POR_DISENO, MAX_FOTOS } from '../lib/diseno';

/** Elegir hasta tres fotos. Se reducen en el móvil antes de enviarlas. */
export function useFotos(fotos, setFotos) {
  const [error, setError] = useState(''); const [leyendo, setLeyendo] = useState(false); const entrada = useRef();
  async function anadir(e) {
    const todas = [...(e.target.files || [])]; const elegidas = todas.slice(0, MAX_FOTOS - fotos.length); e.target.value = '';
    if (!elegidas.length) return;
    setError(''); setLeyendo(true); const listas = []; let fallo = '';
    for (const f of elegidas) { try { listas.push(await prepararFoto(f, 1400, 950_000)); } catch (err) { fallo = err.message; } } // si una falla, las demás entran
    if (listas.length) setFotos((l) => [...l, ...listas].slice(0, MAX_FOTOS));
    if (fallo) setError(elegidas.length > 1 ? `${elegidas.length - listas.length} de las ${elegidas.length} fotos no se han podido abrir. Prueba con otras.` : fallo);
    else if (todas.length > elegidas.length) setError(`Caben ${MAX_FOTOS} fotos: nos quedamos con las primeras. Puedes quitar una y poner otra.`);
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

const PASOS = [[0, 'Midiendo tu espacio…'], [9, 'Buscando sitio a cada maceta…'], [18, 'Plantando en tus fotos…'], [34, 'Contando que estén todas…'], [60, 'Un último repaso…']];
function Creando() {
  const [s, setS] = useState(0);
  useEffect(() => { const t = setInterval(() => setS((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  return <p role="status">{[...PASOS].reverse().find(([d]) => s >= d)[1]}<small>Tarda cerca de un minuto</small></p>;
}

const enFrase = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`);

/** «Así quedaría»: el diseño elegido puesto en las fotos del cliente. */
export default function Vista({ diseno, p, conLuz, fotos, setFotos }) {
  const { customer } = useCustomer();
  const [imagenes, setImagenes] = useState([]); const [enCurso, setEnCurso] = useState([]); const [errores, setErrores] = useState({}); const [aviso, setAviso] = useState('');
  const [ver, setVer] = useState(0); const [quiereNoche, setNoche] = useState(false); const vivo = useRef(true);
  const elegir = useFotos(fotos, setFotos);
  const noche = quiereNoche && conLuz; const version = huella(p); const sinLimite = isAdmin(customer);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  useEffect(() => { let sigue = true; setImagenes([]); listarImagenes(diseno.id).then((l) => { if (sigue) setImagenes(l); }); return () => { sigue = false; }; }, [diseno.id]);
  useEffect(() => { setErrores({}); setAviso(''); }, [p.tipo, noche, version]);

  const lote = `${p.tipo}-${noche}-${version}`; const clave = (i) => `${lote}-${i}`;
  const de = imagenes.filter((x) => x.url && x.propuesta === p.tipo && x.noche === noche); // de la más nueva a la más vieja
  // Con fotos nuevas, las imágenes hechas con otras fotos no valen para comparar: solo cuentan las de esta tanda.
  const esDeEstas = (x) => !fotos.length || x.deFoto === fotos[x.foto]; const huecos = Math.max(fotos.length, ...(fotos.length ? [] : de.map((x) => x.foto + 1)), 0);
  const casillas = Array.from({ length: huecos }, (_, i) => ({ i, antes: fotos[i], img: de.find((x) => x.foto === i && x.huella === version && esDeEstas(x)) || de.find((x) => x.foto === i && esDeEstas(x)), creando: enCurso.includes(clave(i)), error: errores[i] })).filter((c) => c.antes || c.img);
  const c = casillas.find((x) => x.i === ver) || casillas[0];
  const faltan = casillas.filter((x) => x.antes && !x.creando && x.img?.huella !== version);
  const quedan = sinLimite ? Infinity : Math.max(0, IMAGENES_POR_DISENO - imagenes.length - enCurso.length);
  const creando = casillas.some((x) => x.creando); const vieja = c?.img && c.img.huella !== version; const puede = !creando && faltan.length > 0 && faltan.length <= quedan;
  const total = p.conjuntos.reduce((n, x) => n + x.repeticiones, 0); const vistas = Object.values(c?.img?.se_ven || {}).reduce((a, b) => a + b, 0);

  async function crear() {
    const cuales = faltan.map((x) => x.i); const usadas = [...fotos]; const claves = cuales.map(clave); const previas = new Set(imagenes.map((x) => x.id));
    setErrores({}); setAviso(''); setEnCurso((l) => [...l, ...claves]); setVer(cuales[0]);
    const marcar = (l) => l.map((x) => ({ ...x, deFoto: x.propuesta === p.tipo && x.noche === noche && !previas.has(x.id) ? usadas[x.foto] : undefined }));
    // Mientras tanto se va mirando qué hay ya hecho, y cada imagen sale en cuanto está.
    const mirar = async () => {
      const l = await listarImagenes(diseno.id); if (!vivo.current) return 0;
      setImagenes((ya) => { const antes = new Map(ya.map((x) => [x.id, x])); return marcar(l).map((x) => ({ ...x, deFoto: antes.get(x.id)?.deFoto || x.deFoto })); });
      const hechas = l.filter((x) => x.propuesta === p.tipo && x.noche === noche && x.huella === version && !previas.has(x.id)).map((x) => clave(x.foto));
      setEnCurso((e) => e.filter((x) => !hechas.includes(x))); return hechas.length;
    };
    const reloj = setInterval(mirar, 5000);
    try {
      await guardarDiseno(diseno.id, diseno.resultado); // la imagen se hace con lo guardado
      const salen = await pedirImagenes({ diseno: diseno.id, propuesta: p.tipo, fotos: usadas, noche, solo: cuales });
      await mirar(); if (vivo.current) setErrores(Object.fromEntries(salen.filter((x) => x.error).map((x) => [x.foto, x.error])));
    } catch (e) {
      if (e.cortada) for (let k = 0; k < 24 && vivo.current; k++) { if (await mirar() >= cuales.length) break; await new Promise((ok) => setTimeout(ok, 5000)); if (k === 23) setAviso(e.message); }
      else if (vivo.current) setAviso(e.message);
    }
    clearInterval(reloj); if (vivo.current) setEnCurso((l) => l.filter((x) => !claves.includes(x)));
  }
  async function borrar(img) {
    try { await borrarImagen(img.ruta); setImagenes((l) => l.map((x) => (x.id === img.id ? { ...x, url: null } : x))); } catch (e) { setErrores({ [img.foto]: e.message }); }
  }
  function quitarFoto(i) { setFotos((l) => l.filter((_, k) => k !== i)); setVer(0); }

  const grupos = Object.keys(c?.img?.se_ven || {});
  return (
    <div className="vis">
      {elegir.campo}
      {!casillas.length && <button className="vis-anadir" disabled={elegir.leyendo} onClick={elegir.abrir}><Icon.Camera size={26}/><b>{elegir.leyendo ? 'Un momento…' : 'Míralo en tu espacio'}</b><span>Añade hasta {MAX_FOTOS} fotos desde distintos ángulos y te enseño cómo quedaría</span></button>}
      {casillas.length > 0 && <>
        {conLuz && <div className="dis-seg" style={{ marginBottom: 10 }}>{[[false, 'De día'], [true, 'Al anochecer']].map(([v, t]) => <button key={t} aria-pressed={noche === v} disabled={creando} onClick={() => setNoche(v)}>{t}</button>)}</div>}
        {c.img && !c.creando && c.antes ? <AntesDespues antes={c.antes} despues={c.img.url}/>
          : <div className={`vis-foto${c.creando ? ' creando' : c.img ? '' : ' espera'}`}>
            <img src={c.creando ? c.antes : c.img?.url || c.antes} alt={c.img ? 'Tu espacio con el diseño puesto' : 'Tu espacio ahora'}/>
            {c.creando && <Creando/>}
            {!c.creando && !c.img && puede && <button className="principal" onClick={crear}>Ver cómo quedaría<small>{faltan.length === 1 ? 'en tu foto' : `en tus ${faltan.length} fotos`}</small></button>}
          </div>}
        <div className="vis-tiras">
          {casillas.map((x) => <div key={x.i}><button aria-label={`Foto ${x.i + 1}`} aria-pressed={x.i === c.i} className={x.creando ? 'creando' : ''} onClick={() => setVer(x.i)}><img src={x.creando ? x.antes : x.img?.url || x.antes} alt=""/></button>{x.antes && !x.img && !creando && <button className="quitar" aria-label={`Quitar la foto ${x.i + 1}`} onClick={() => quitarFoto(x.i)}><Icon.Close size={12}/></button>}</div>)}
          {fotos.length < MAX_FOTOS && !creando && <div><button className="mas" disabled={elegir.leyendo} onClick={elegir.abrir}><Icon.Camera size={20}/>{elegir.leyendo ? 'Un momento…' : fotos.length ? 'Otro ángulo' : 'Mis fotos'}</button></div>}
        </div>
        {fotos.length === 1 && !c.img && !creando && <p className="ayuda" style={{ fontSize: 14 }}>Con otro ángulo se reparten mejor las macetas y ves el espacio entero.</p>}
        {(c.error || aviso) && <p className="dis-error" role="alert" style={{ margin: '10px 0 0' }}>{c.error || aviso}</p>}
        {c.img && !c.creando && (
          <div className="vis-pie">
            <p>{vieja ? 'Has cambiado el diseño: esta imagen es de antes.' : vistas ? <><b>{vistas >= total ? `Se ven ${total === 1 ? 'la maceta' : `las ${total} macetas`} de tu lista.` : `Aquí se ven ${vistas} de tus ${total}: ${grupos.length === 1 ? 'el grupo' : 'los grupos'} ${enFrase(grupos)} del plano.`}</b> Imagen orientativa hecha con inteligencia artificial.</> : 'Imagen orientativa hecha con inteligencia artificial: lo que vale es la lista.'}</p>
            <button aria-label="Compartir la imagen" onClick={() => compartir(c.img.url, p.titulo)}><Icon.Share size={19}/></button>
            <button aria-label="Borrar la imagen" onClick={() => borrar(c.img)}><Icon.Close size={17}/></button>
          </div>
        )}
        {c.img && puede && <button className="suave" onClick={crear}>{faltan.some((x) => x.img) ? `Actualizar ${faltan.length === 1 ? 'la imagen' : `las ${faltan.length} imágenes`}` : `Crear ${faltan.length === 1 ? 'la que falta' : `las ${faltan.length} que faltan`}`}{Number.isFinite(quedan) ? ` · te quedan ${quedan}` : ''}</button>}
        {!creando && faltan.length > quedan && <p className="ayuda" style={{ fontSize: 14 }}>{quedan ? `A este diseño le quedan ${quedan} imágenes: quita alguna foto.` : `Este diseño ya tiene sus ${IMAGENES_POR_DISENO} imágenes.`}</p>}
      </>}
      {elegir.error && <p className="dis-error" role="alert" style={{ marginTop: 10 }}>{elegir.error}</p>}
    </div>
  );
}
