import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';
import { fotoProducto, siFalla } from '../lib/foto-producto';
import { nombreProducto } from '../lib/producto';
import { DIAS_FLORES, buscarEspecies, cuando, cuantasNecesitan, cpValido, provinciaDe, sumar } from '../lib/cuidados';
import { nombreAlCambiar, nombreLibre, sinMote } from '../lib/nombres';
import { NO_GUARDADO, porQue } from '../lib/useSelva';
import { useCustomer } from '../context/CustomerContext';
import { puedeAvisos } from '../lib/avisos';
import { useAvisos } from './Avisos';
import Historial from './Historial';
import { planDe } from '../lib/sintomas';
import Remedios from './Remedios';

const LUZ = { sol: 'Le da el sol', media: 'Mucha luz, sin sol directo', sombra: 'Poca luz' };
const guardado = { leer: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, poner: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } } };

export function Foto({ s, planta, producto, alt = '' }) {
  const p = producto || s.foto(planta);
  return <img src={fotoProducto(p)} onError={siFalla(p)} alt={alt} loading="lazy"/>;
}
export const Op = ({ icono, children, sub, ...resto }) => <button className="mp-op" {...resto}>{icono && <i aria-hidden="true">{icono}</i>}<span>{children}{sub && <small>{sub}</small>}</span><Icon.Chevron size={16}/></button>;

// ─── Hoy: una cosa cada vez, con dos botones ───
const PREGUNTAS = {
  tierra: { titulo: '¿Cómo está la tierra?', ayuda: 'Mete un dedo hasta la mitad y mira si sale manchado.', botones: [['riego', 'Seca, la riego'], ['humeda', 'Aún está húmeda']] },
  mirada: { titulo: '¿Cómo la ves?', botones: [['bien', '🙂', 'Bien'], ['regular', '😐', 'Regular'], ['mal', '🙁', 'Mal']] },
  cura: { titulo: '¿Has hecho ya esto?', botones: [['cura', 'Sí, ya está'], ['luego', 'Todavía no']] },
  sitio: { titulo: '¿Dónde la tienes?', ayuda: 'Así sabemos cada cuánto hay que mirarla.' },
  frio: { titulo: 'Protégela del frío', botones: [['frio', 'Ya está'], ['luego', 'Más tarde']] },
  abono: { titulo: 'Le toca abono', ayuda: 'Mézclalo con el agua de riego. La cantidad, la que diga el envase.', botones: [['abono', 'Ya está'], ['luego', 'Más tarde']] },
  maceta: { titulo: '¿Le salen raíces por debajo?', ayuda: 'Levanta la maceta y mira los agujeros.', botones: [['maceta_si', 'Sí'], ['maceta_no', 'No']] },
};
const POR_DIA = 3;

export function Hoy({ s, ir, children }) {
  const [hecho, setHecho] = useState(null); const [ocupado, setOcupado] = useState(false); const [fallo, setFallo] = useState('');
  const [cuenta, setCuenta] = useState(() => { const g = guardado.leer('selva_hoy'); return g?.dia === s.hoy ? g.n : 0; });
  const [seguir, setSeguir] = useState(false);
  const contar = (n) => { setCuenta(n); guardado.poner('selva_hoy', { dia: s.hoy, n }); };

  const noSale = (e, planta) => { setHecho(e.adelantado ? { texto: `${planta.nombre}. ${e.aviso}` } : null); if (!e.adelantado) setFallo(porQue(e)); }; // que otro se adelante no es un error
  async function hacer(que, planta, datos, texto) {
    if (ocupado) return; setOcupado(true); setFallo('');
    try {
      const r = await s.responder(planta, que, datos);
      if (que !== 'sitio') contar(cuenta + 1);
      setHecho({ texto: texto(r.planta), deshacer: async () => { try { await r.deshacer(); if (que !== 'sitio') contar(Math.max(0, cuenta)); setHecho(null); } catch (e) { noSale(e, planta); } } });
      return r.planta;
    } catch (e) { console.error('[hoy]', e.message); noSale(e, planta); } finally { setOcupado(false); }
  }
  async function pulsar(t, que) {
    const { planta } = t; const n = planta.nombre; const mirar = (p) => s.proximo(p).texto.replace('Mirar la tierra', 'Volvemos a mirar');
    if (que === 'maceta_si') return ir('maceta', { plantaId: planta.id });
    if (['bien', 'regular', 'mal'].includes(que)) {
      await hacer('mirada', planta, { respuesta: que }, () => `${n}: ${que === 'bien' ? 'va bien. Nos alegramos.' : `apuntado. Vuelve a mirarla ${cuando(sumar(s.hoy, 7), s.hoy)}.`}`);
      if (que !== 'bien') ir('guia', { plantaId: planta.id }); return;
    }
    if (que === 'luego') return hacer('luego', planta, { motivo: t.tipo === 'cura' ? 'pasos' : t.tipo }, () => `${n}: volverá a salir aquí ${{ frio: 'en tres días', cura: 'en dos días' }[t.tipo] || 'en dos semanas'}.`);
    return hacer(que, planta, {}, (p) => ({ riego: `${n}: regada. ${mirar(p)}.`, humeda: `${n}: mejor esperar. ${mirar(p)}.`, abono: `${n}: abonada.`, cura: `${n}: muy bien. ${s.estado(p).motivo}.`, frio: `${n}: protegida.`, maceta_no: `${n}: no le hace falta. No compres nada.` })[que]);
  }

  const otros = s.plantas.filter((p) => s.otroHoy(p));
  const preparar = s.tareas.filter((t) => t.tipo === 'sitio'); const resto = s.tareas.filter((t) => t.tipo !== 'sitio');
  const queda = seguir ? resto : resto.slice(0, Math.max(0, POR_DIA - cuenta));
  const t = preparar[0] || queda[0]; const total = preparar.length || cuantasNecesitan(resto); // el mismo número que sale en «Tus plantas»
  const sigue = t?.tipo === 'mirada' && t.planta.estado !== 'bien'; // ya estaba en observación
  const primera = s.plantas.map((p) => s.proximo(p)).filter((p) => p.tipo === 'tierra' && p.dia > s.hoy).sort((a, b) => a.dia.localeCompare(b.dia))[0];

  return (
    <section className="mp-hoy" aria-label="Lo que toca hoy">
      {!hecho && !fallo && otros.length > 0 && <p className="mp-hecho"><span>{otros.length > 2 ? `Hoy ya se han cuidado ${otros.length} plantas en casa.` : otros.map((p) => `${p.nombre}: ${s.otroHoy(p)}.`).join(' ')}</span></p>}
      {hecho && <p className="mp-hecho" role="status"><span>{hecho.texto}</span>{hecho.deshacer && <button onClick={hecho.deshacer}>Deshacer</button>}</p>}
      {fallo && <p className="dis-error" role="alert">{fallo}</p>}
      {t ? (
        <div className="mp-tarea" key={t.id}>
          <header>
            <button className="mp-mini" aria-label={`Ver ${t.planta.nombre}`} onClick={() => ir('ficha', { plantaId: t.planta.id })}><Foto s={s} planta={t.planta}/></button>
            <p><small className="hoy">{t.tipo === 'sitio' ? 'Para empezar' : 'Hoy'}{total > 1 && ` · quedan ${total}`}</small>{t.planta.nombre}{s.iguales(t.planta).length > 0 && s.contexto(t.planta).zona && <small>{s.contexto(t.planta).zona.nombre}</small>}</p>
          </header>
          <h2>{sigue ? '¿Cómo sigue?' : PREGUNTAS[t.tipo].titulo}</h2>
          {t.tipo === 'cura' && <Plan plan={planDe(t.planta)}/>}
          {sigue && <p className="ayuda">Lo seco no vuelve a ser verde: fíjate en si va a más y en las hojas nuevas.</p>}
          {(t.texto || PREGUNTAS[t.tipo].ayuda) && <p className="ayuda">{t.texto || PREGUNTAS[t.tipo].ayuda}</p>}
          {t.tipo === 'sitio' ? (
            <div className="mp-botones varios">
              {s.zonas.map((z) => <button key={z.id} disabled={ocupado} onClick={() => hacer('sitio', t.planta, { respuesta: z.id }, () => `${t.planta.nombre} vive en ${z.nombre}.`)}>{z.nombre}</button>)}
              <button className={s.zonas.length ? 'otro' : 'fuerte'} onClick={() => ir('sitio', { plantaId: t.planta.id })}>{s.zonas.length ? 'Otro sitio' : 'Elegir sitio'}</button>
            </div>
          ) : (
            <div className={`mp-botones ${t.tipo === 'mirada' ? 'caras' : ''}`}>
              {PREGUNTAS[t.tipo].botones.map(([que, texto, pie], i) => <button key={que} disabled={ocupado} className={i === 0 && t.tipo !== 'mirada' && t.tipo !== 'maceta' ? 'fuerte' : ''} onClick={() => pulsar(t, que)}>{pie ? <><i aria-hidden="true">{texto}</i>{sigue ? { bien: 'Mejor', regular: 'Igual', mal: 'Peor' }[que] : pie}</> : texto}</button>)}
            </div>
          )}
          {t.tipo === 'mirada' && <button className="suave" onClick={() => ir('baja', { plantaId: t.planta.id })}>Ya no la tengo</button>}
        </div>
      ) : resto.length ? (
        <div className="mp-aldia"><b>Por hoy es suficiente</b><p>Puedes dejar el resto para mañana.</p><button className="suave" onClick={() => setSeguir(true)}>Seguir ahora ({resto.length})</button></div>
      ) : (
        <div className="mp-aldia"><b>Todo al día</b>{primera && <p>{primera.texto}.</p>}</div>
      )}
      {children}
      <OfreceAvisos s={s} luego={<PideCP s={s}/>}/>
    </section>
  );
}

/** Lo que se le recomendó, para no tener que buscarlo. */
const Plan = ({ plan }) => plan && <><p className="ayuda">{plan.causa}.</p><ol className="mp-pasos">{plan.hacer.map((h) => <li key={h}>{h}</li>)}</ol></>;

/** Los avisos se ofrecen cuando ya hay algo que avisar, no al abrir la app. Mientras tanto no se pregunta nada más. */
function OfreceAvisos({ s, luego }) {
  const { customer } = useCustomer(); const a = useAvisos();
  const [oculto, setOculto] = useState(() => (guardado.leer('selva_avisos_luego') || '') > s.hoy);
  if (a.dicho) return <p className="mp-hecho" role="status" style={{ marginTop: 12 }}><span>Avisos encendidos. Sal un momento de la app y verás llegar uno de prueba.</span></p>;
  if (!puedeAvisos(customer) || oculto || !s.zonas.length || !['apagados', 'instalar'].includes(a.estado)) return luego;
  return (
    <div className="mp-cp">
      <p className="mp-pregunta">¿Te avisamos cuando te necesiten?<small>{a.estado === 'instalar' ? 'En iPhone hace falta tener Selva en la pantalla de inicio: pulsa compartir y elige «Añadir a pantalla de inicio».' : 'Una vez al día como mucho, por la mañana. Sin publicidad.'}</small></p>
      {a.fallo && <p className="mp-fallo" role="alert">{a.fallo}</p>}
      <div>{a.estado === 'apagados' && <button className="ancho" disabled={a.ocupado} onClick={a.encender}>{a.ocupado ? 'Un momento…' : 'Sí, avísame'}</button>}<button className="tenue" onClick={() => { guardado.poner('selva_avisos_luego', sumar(s.hoy, 30)); setOculto(true); }}>Ahora no</button></div>
    </div>
  );
}

/** El código postal, una vez y solo cuando sirve: con plantas ya apuntadas. */
export function PideCP({ s, texto = 'Con tu código postal sabemos cuándo puede helar en tu zona.', siempre = false, alGuardar }) {
  const [v, setV] = useState(''); const [fallo, setFallo] = useState(''); const [ocupado, setOcupado] = useState(false);
  const [oculto, setOculto] = useState(() => (guardado.leer('selva_cp_luego') || '') > s.hoy);
  if (siempre ? s.suCP : s.cp || oculto || !s.zonas.length) return null; // para el frío vale el de la casa; para las fotos con IA, el de cada uno
  async function enviar(e) {
    e.preventDefault(); if (!cpValido(v)) { setFallo('Son cinco números, por ejemplo 31195.'); return; }
    setOcupado(true);
    try { await s.ponerCP(v); alGuardar?.(); } catch { setFallo(NO_GUARDADO); } finally { setOcupado(false); }
  }
  return (
    <form className="mp-cp" onSubmit={enviar}>
      <label htmlFor="cp">¿Dónde vives?<small>{texto}</small></label>
      <div><input id="cp" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder="Código postal" value={v} aria-describedby={fallo ? 'cp-fallo' : undefined} onChange={(e) => { setV(e.target.value.replace(/\D/g, '')); setFallo(''); }}/><button disabled={ocupado}>Guardar</button></div>
      {provinciaDe(v) && !fallo && <p className="ayuda">{provinciaDe(v)}</p>}
      {fallo && <p id="cp-fallo" className="mp-fallo" role="alert">{fallo}</p>}
      {!siempre && <button type="button" className="suave" onClick={() => { guardado.poner('selva_cp_luego', sumar(s.hoy, 30)); setOculto(true); }}>Ahora no</button>}
    </form>
  );
}

// ─── Tus plantas, por sitios ───
export function Lista({ s, ir }) {
  const grupos = [...s.zonas.map((z) => ({ z, plantas: s.plantas.filter((p) => p.zona_id === z.id) })), { z: null, plantas: s.plantas.filter((p) => !p.zona_id) }].filter((g) => g.plantas.length);
  return (
    <section aria-label="Tus plantas">
      <div className="mp-titulo"><h2>Tus plantas{s.cuantas > 0 && <small>{s.cuantas === 1 ? '1 te necesita' : `${s.cuantas} te necesitan`}</small>}</h2><button onClick={() => ir('anadir')}><Icon.Plus size={16}/> Añadir</button></div>
      {grupos.map(({ z, plantas }) => (
        <div key={z?.id || 'sin'}>
          {z ? <button className="mp-zona" onClick={() => ir('zona', { zonaId: z.id })}>{z.nombre}<small>Cambiar</small></button> : <p className="mp-zona">Falta saber dónde viven</p>}
          <div className="mp-rejilla">{plantas.map((p) => [p, s.pide(p)]).sort(([, a], [, b]) => Boolean(b) - Boolean(a)).map(([p, pide]) => { return (
            <button key={p.id} className={pide ? 'atencion' : ''} onClick={() => ir('ficha', { plantaId: p.id })}>
              {pide?.hoy && <em>Hoy</em>}<Foto s={s} planta={p}/>
              <b>{p.nombre}{p.unidades > 1 && ` (${p.unidades})`}</b>
              <small>{pide ? pide.texto : s.otroHoy(p) || ({ mejora: 'Recuperándose', vigilar: s.estado(p).motivo }[s.estado(p).nivel] || s.proximo(p).texto)}</small>
            </button>); })}</div>
        </div>
      ))}
    </section>
  );
}

// Se van solas a las dos semanas. «Quitar» se recuerda en este móvil: para tan pocos días no hace falta más.
const claveFlor = (f) => `${f.producto.id} ${f.dia}`;
export function Flores({ s }) {
  const [fuera, setFuera] = useState(() => guardado.leer('selva_flores_fuera') || []); const [ultima, setUltima] = useState(null);
  const poner = (lista) => { setFuera(lista); guardado.poner('selva_flores_fuera', lista); };
  const quitar = (f) => { poner([...fuera.filter((k) => k.slice(-10) >= sumar(s.hoy, -DIAS_FLORES)), claveFlor(f)]); setUltima(f); };
  const flores = s.flores.filter((f) => !fuera.includes(claveFlor(f)));
  const dicho = ultima && <p className="mp-hecho" role="status" style={{ marginTop: 10 }}><span>{nombreProducto(ultima.producto)}: fuera de tus flores.</span><button onClick={() => { poner(fuera.filter((k) => k !== claveFlor(ultima))); setUltima(null); }}>Deshacer</button></p>;
  if (!flores.length) return dicho ? <section aria-label="Tus flores" style={{ marginTop: 28 }}>{dicho}</section> : null;
  return (
    <section aria-label="Tus flores">
      <div className="mp-titulo"><h2>Tus flores</h2></div>{dicho}
      <div className="mp-flores">{flores.map((f) => <div key={f.producto.id}><Foto s={s} producto={f.producto}/><span><b>{nombreProducto(f.producto)}</b><small>{f.dias === 0 ? 'Compradas hoy' : f.dias === 1 ? 'Compradas ayer' : `Hace ${f.dias} días`}</small></span><button aria-label={`Quitar ${nombreProducto(f.producto)}`} onClick={() => quitar(f)}>Quitar</button></div>)}
        <p>Cambia el agua cada dos días y corta un poco el tallo. Lejos del sol, del radiador y de la fruta duran más.</p>
        <p>Se quitan solas a las dos semanas. Si se pasan antes, pulsa «Quitar».</p></div>
    </section>
  );
}

// ─── Dónde vive ───
const DENTRO = ['Salón', 'Cocina', 'Dormitorio', 'Baño', 'Despacho', 'Entrada']; const FUERA = ['Terraza', 'Balcón', 'Patio', 'Jardín']; const VARIOS = ['Dormitorio', 'Baño', 'Balcón'];
export function DondeVive({ s, planta, listo, ir }) {
  const [z, setZ] = useState(null); const [ocupado, setOcupado] = useState(false); const [fallo, setFallo] = useState('');
  const usado = (n) => s.zonas.some((q) => q.nombre === n); const libre = (n) => { let x = n; for (let i = 2; usado(x); i++) x = `${n} ${i}`; return x; };
  // Los sitios que ya tiene no se repiten; de dormitorios y baños puede haber más de uno.
  const ofrecer = (lista, fuera) => lista.filter((n) => !usado(n) || VARIOS.includes(n)).map((n) => <button key={n} onClick={() => setZ({ nombre: libre(n), fuera })}>{usado(n) ? `Otro ${n.toLowerCase()}` : n}</button>);
  async function guardar(zona) {
    if (ocupado) return; setOcupado(true); setFallo('');
    try { const id = zona.id || (await s.nuevaZona(zona)).id; if (planta) await s.responder(planta, 'sitio', { respuesta: id }); listo(); } catch (e) { console.error('[zona]', e.message); setFallo(porQue(e)); setOcupado(false); }
  }
  const aviso = fallo && <p className="dis-error" role="alert" style={{ marginTop: 12 }}>{fallo}</p>;
  if (!z) return (
    <>
      {planta && <p className="ayuda">{planta.nombre}</p>}<h1>¿Dónde la tienes?</h1>{aviso}
      {planta?.unidades > 1 && !planta.zona_id && planta.customer_id === s.yo && <p className="mp-hecho" style={{ marginTop: 12 }}><span>Son {planta.unidades}. ¿No van todas al mismo sitio?</span><button onClick={() => ir('cuantas', { plantaId: planta.id })}>Separarlas</button></p>}
      {s.zonas.length > 0 && <><p className="dis-grupo">Tus sitios</p><div className="mp-sitios">{s.zonas.map((q) => <button key={q.id} disabled={ocupado} aria-pressed={planta?.zona_id === q.id} onClick={() => guardar(q)}>{q.nombre}</button>)}</div></>}
      <p className="dis-grupo">{s.zonas.length ? 'Otro sitio, dentro de casa' : 'Dentro de casa'}</p><div className="mp-sitios">{ofrecer(DENTRO, false)}</div>
      <p className="dis-grupo">{s.zonas.length ? 'Otro sitio, fuera' : 'Fuera'}</p><div className="mp-sitios">{ofrecer(FUERA, true)}</div>
    </>
  );
  if (!z.luz) return (
    <>
      <h1>¿Cuánto sol hay ahí?</h1><p className="ayuda">{z.nombre}. Piensa en el sitio exacto, no en toda la habitación.</p>
      <div className="mp-ops">{[['sol', '☀️', 'Le da el sol varias horas'], ['media', '⛅', 'Hay mucha luz, pero casi no le da el sol'], ['sombra', '☁️', 'Es un sitio con poca luz']].map(([luz, i, t]) => <Op key={luz} icono={i} disabled={ocupado} onClick={() => (z.fuera ? setZ({ ...z, luz }) : guardar({ ...z, luz }))}>{t}</Op>)}</div>{aviso}
    </>
  );
  return (
    <>
      <h1>¿Le llueve encima?</h1><p className="ayuda">{z.nombre}. Si le llueve, avisamos menos en los meses húmedos.</p>
      <div className="mp-ops"><Op icono="🌧️" disabled={ocupado} onClick={() => guardar({ ...z, llueve: true })}>Sí</Op><Op icono="⛱️" disabled={ocupado} onClick={() => guardar({ ...z, llueve: false })}>No, está a cubierto</Op></div>{aviso}
    </>
  );
}

export function EditarZona({ s, zona, listo }) {
  const [nombre, setNombre] = useState(zona.nombre); const [fallo, setFallo] = useState('');
  const hacer = (f) => async () => { try { await f(); listo(); } catch { setFallo(NO_GUARDADO); } };
  const cambiar = async (c) => { try { await s.editarZona(zona.id, c); setFallo(''); } catch { setFallo(NO_GUARDADO); } };
  return (
    <>
      <h1>{zona.nombre}</h1>{fallo && <p className="dis-error" role="alert">{fallo}</p>}
      <form className="mp-cp" onSubmit={(e) => { e.preventDefault(); if (nombre.trim()) hacer(() => s.editarZona(zona.id, { nombre: nombre.trim() }))(); }}><label htmlFor="zn">Nombre</label><div><input id="zn" maxLength={40} value={nombre} onChange={(e) => setNombre(e.target.value)}/><button>Guardar</button></div></form>
      <h2>Luz</h2><div className="mp-sitios">{Object.entries(LUZ).map(([k, t]) => <button key={k} aria-pressed={zona.luz === k} onClick={() => cambiar({ luz: k })}>{t}</button>)}</div>
      <h2>Está</h2><div className="mp-sitios"><button aria-pressed={!zona.fuera} onClick={() => cambiar({ fuera: false, llueve: false })}>Dentro de casa</button><button aria-pressed={zona.fuera && !zona.llueve} onClick={() => cambiar({ fuera: true, llueve: false })}>Fuera, a cubierto</button><button aria-pressed={zona.fuera && zona.llueve} onClick={() => cambiar({ fuera: true, llueve: true })}>Fuera, le llueve</button></div>
      <button className="suave" style={{ marginTop: 24 }} onClick={hacer(() => s.quitarZona(zona.id))}>Quitar este sitio (las plantas se quedan)</button>
    </>
  );
}

// ─── Añadir una planta ───
const TIPOS = [['poca', '🌵', 'Cactus o planta de hojas gordas'], ['media', '🪴', 'Planta de hojas verdes'], ['mucha', '🌸', 'Planta con flores, o del huerto']];
export function Buscador({ s, elegir, children }) {
  const [q, setQ] = useState('');
  const lista = buscarEspecies(s.especies, q); const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  return (
    <>
      <label className="mp-buscar"><Icon.Search size={18}/><input type="search" placeholder="Busca por su nombre" aria-label="Buscar planta" value={q} onChange={(e) => setQ(e.target.value)}/></label>
      <div className="mp-especies">{lista.map(({ especie: e, como }) => <button key={e.slug} onClick={() => elegir(e, como ? mayus(como) : e.nombre)}><Foto s={s} producto={s.fotos[e.slug] || { nombre: e.nombre }}/><span>{como ? mayus(como) : e.nombre}{como && <small>{e.nombre}</small>}</span><Icon.Chevron size={16}/></button>)}</div>
      {!lista.length && <p className="ayuda">No tenemos ninguna con ese nombre.</p>}
      {children?.(q)}
    </>
  );
}
/** Qué planta es: del buscador o, si no se sabe, por a cuál se parece. */
function QuePlanta({ s, titulo, ayuda, fallo, ocupado, elegir, llamada = '' }) {
  const [otra, setOtra] = useState(null); const aviso = fallo && <p className="dis-error" role="alert">{fallo}</p>;
  if (otra !== null) return (
    <>
      <h1>¿A cuál se parece más?</h1><p className="ayuda">No hace falta acertar: iremos ajustando con lo que nos cuentes.</p>{aviso}
      <div className="mp-cp"><label htmlFor="pn">¿Cómo la llamas?</label><div><input id="pn" maxLength={80} placeholder="Por ejemplo, la del salón" value={otra} onChange={(e) => setOtra(e.target.value)}/></div></div>
      <div className="mp-ops">{TIPOS.map(([agua, i, t]) => <Op key={agua} icono={i} disabled={ocupado} onClick={() => elegir({ nombre: otra.trim() || t, agua })}>{t}</Op>)}</div>
    </>
  );
  return (
    <>
      <h1>{titulo}</h1>{ayuda && <p className="ayuda">{ayuda}</p>}{aviso}
      <button className="mp-nose" onClick={() => setOtra(llamada)}>No lo sé, o no está en la lista</button>
      <Buscador s={s} elegir={(e, nombre) => elegir({ nombre, especie: e.slug })}/>
    </>
  );
}
export function Anadir({ s, listo }) {
  const [ocupado, setOcupado] = useState(false); const [fallo, setFallo] = useState('');
  async function crear(p) { if (ocupado) return; setOcupado(true); try { listo(await s.nuevaPlanta(p)); } catch (e) { console.error('[añadir]', e.message); setFallo(NO_GUARDADO); setOcupado(false); } }
  return <QuePlanta s={s} titulo="¿Qué planta es?" fallo={fallo} ocupado={ocupado} elegir={crear}/>;
}
/** Se apuntó como otra: cambia la especie sin perder su historia. */
export function CambiarEspecie({ s, planta, listo }) {
  const [ocupado, setOcupado] = useState(false); const [fallo, setFallo] = useState(''); const { especie } = s.contexto(planta);
  async function cambiar(p) {
    if (ocupado) return; if (p.especie && p.especie === planta.especie) return listo();
    const nombre = p.especie ? (especie || !TIPOS.some(([, , t]) => t === planta.nombre) ? nombreAlCambiar(s.plantas, planta, especie, p.nombre) : nombreLibre(s.plantas, p.nombre, planta.id)) : nombreLibre(s.plantas, p.nombre, planta.id);
    setOcupado(true); setFallo(''); try { await s.responder(planta, 'especie', { respuesta: { ...p, nombre } }); listo(); } catch (e) { console.error('[especie]', e.message); setFallo(porQue(e)); setOcupado(false); }
  }
  return <QuePlanta s={s} titulo="¿Qué planta es en realidad?" ayuda="Su historia, sus fotos y su sitio se quedan como están. Solo cambian los consejos y cada cuánto hay que mirarla." fallo={fallo} ocupado={ocupado} elegir={cambiar} llamada={especie && sinMote(planta, especie) ? '' : planta.nombre}/>;
}

// ─── La ficha ───
const FRIO = { resiste: 'Aguanta el invierno fuera', protege: 'Fuera, con protección si hiela', no_hiela: 'Que no le hiele', temporada: 'Es de temporada', interior: 'Siempre dentro de casa' };
const SEGURIDAD = { segura: 'Sin peligro conocido', toxica: 'Tóxica si se la comen', pinchos: 'Tiene pinchos' };
const LUZ_GUSTA = { sol: 'Le gusta el sol', media: 'Mucha luz, sin sol directo', sombra: 'Aguanta con poca luz' };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function LoQueLeGusta({ e }) {
  if (!e) return null;
  const filas = [['Luz', LUZ_GUSTA[e.luz[0]]], ['Agua', e.mirar_invierno && `Mira la tierra cada ${e.mirar_invierno} días en invierno y cada ${e.mirar_verano} en verano`], ['Frío', FRIO[e.frio]],
    ['Abono', e.abono_cada ? `De ${MESES[e.abono_desde - 1]} a ${MESES[e.abono_hasta - 1]}` : 'No le hace falta'], ['Poda', e.poda_meses?.length ? `En ${e.poda_meses.map((m) => MESES[m - 1]).join(' y ')}` : null], ['Niños y mascotas', SEGURIDAD[e.seguridad] || 'Sin confirmar: mejor fuera de su alcance']].filter(([, v]) => v);
  return <><dl className="mp-datos">{filas.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{e.nota && <p className="ayuda">{e.nota}</p>}</>;
}

export function Ficha({ s, planta, ir, otra }) {
  const [fallo, setFallo] = useState(''); const [dicho, setDicho] = useState(null); const [ocupado, setOcupado] = useState(false); const camara = useRef();
  const { especie, zona } = s.contexto(planta); const e = s.estado(planta); const px = s.proximo(planta); const sitio = s.sitio(planta);
  const toca = px.tipo === 'tierra' && px.dia <= s.hoy; const hoyRegada = planta.ultimo_riego === s.hoy; const plan = planDe(planta); const curar = plan && !planta.aplazado?.cura; const enferma = planta.estado !== 'bien'; const regada = (p) => `Regada. ${s.proximo(p).texto}.`;
  const noSale = (e) => { setDicho(e.adelantado ? { texto: e.aviso } : null); if (!e.adelantado) setFallo(porQue(e)); };
  async function hacer(que, texto, datos = {}) { if (ocupado) return; setOcupado(true); setFallo(''); try { const r = await s.responder(planta, que, datos); setDicho({ texto: texto(r.planta), deshacer: async () => { try { await r.deshacer(); setDicho(null); } catch (e) { noSale(e); } } }); } catch (e) { noSale(e); } finally { setOcupado(false); } }
  async function retratar(ev) { const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return; setOcupado(true); setFallo(''); try { await s.ponerFoto(planta, f); } catch (e2) { console.error('[foto]', e2.message); setFallo('No se ha podido guardar la foto. Prueba con otra.'); } finally { setOcupado(false); } }
  return (
    <>
      <div className="mp-portada"><Foto s={s} planta={planta} alt={especie?.nombre || planta.nombre}/>
        <input ref={camara} type="file" accept="image/*" hidden onChange={retratar}/><button onClick={() => camara.current?.click()} disabled={ocupado}><Icon.Camera size={18}/> {s.mias[planta.id] ? 'Cambiar foto' : 'Poner mi foto'}</button></div>
      <div className="mp-nombre"><h1>{planta.nombre}</h1><button onClick={() => ir('mote', { plantaId: planta.id })}>Cambiar nombre</button></div>
      {fallo && <p className="dis-error" role="alert">{fallo}</p>}
      {dicho && <p className="mp-hecho" role="status"><span>{dicho.texto}</span>{dicho.deshacer && <button onClick={dicho.deshacer}>Deshacer</button>}</p>}
      {s.otroHoy(planta) && !dicho && <p className="mp-hecho"><span>{s.otroHoy(planta)}.</span></p>}
      <button className="mp-fila" onClick={() => ir('cual', { plantaId: planta.id })}><span><small>Qué planta es</small>{especie ? especie.nombre : 'Dinos cuál, si lo sabes'}</span><em>{especie ? 'Cambiar' : 'Elegir'}</em></button>
      <button className="mp-fila" onClick={() => ir('sitio', { plantaId: planta.id })}><span><small>Vive en</small>{zona ? zona.nombre : 'Dinos dónde'}</span><em>{zona ? 'Cambiar' : 'Elegir'}</em></button>
      {planta.unidades > 1 && <button className="mp-fila" onClick={() => ir('cuantas', { plantaId: planta.id })}><span><small>Cuántas son</small>{planta.unidades}, juntas</span><em>Cambiar</em></button>}
      {sitio && <p className="dis-aviso">{sitio}</p>}
      {zona && !((toca || hoyRegada) && e.nivel === 'bien') && <div className={`mp-estado ${e.nivel}`}>
        <p><small>{{ bien: 'Va bien', vigilar: 'A vigilar', riesgo: 'En riesgo', mejora: 'Recuperándose' }[e.nivel]}</small>{e.nivel === 'bien' ? px.texto : e.motivo}</p>
        {curar && <><ol className="mp-pasos">{plan.hacer.map((h) => <li key={h}>{h}</li>)}</ol><button className="principal" disabled={ocupado} onClick={() => hacer('cura', (p) => `Muy bien. ${s.estado(p).motivo}.`)}>Ya lo he hecho</button></>}
        {enferma && <button className="suave" disabled={ocupado} onClick={() => hacer('mirada', () => 'Va bien. Nos alegramos.', { respuesta: 'bien' })}>Ya está bien</button>}
      </div>}
      {zona && (hoyRegada ? <div className="mp-estado bien"><p><small>Regada hoy</small>{px.texto}</p></div>
        : toca ? <div className="mp-tarea quieta"><h2>¿Cómo está la tierra?</h2><p className="ayuda">Hoy toca mirarla. Mete un dedo hasta la mitad.</p><div className="mp-botones"><button className="fuerte" disabled={ocupado} onClick={() => hacer('riego', regada)}>Seca, la riego</button><button disabled={ocupado} onClick={() => hacer('humeda', (p) => `Mejor esperar. ${s.proximo(p).texto}.`)}>Aún está húmeda</button></div></div>
        : <>{e.nivel !== 'bien' && <p className="ayuda" style={{ margin: '0 0 10px' }}>{px.texto}.</p>}<button className={curar ? 'suave' : 'principal'} disabled={ocupado} onClick={() => hacer('riego', regada)}>La he regado hoy</button></>)}
      <div className="mp-ops">
        <Op icono="🩺" onClick={() => ir('guia', { plantaId: planta.id })}>¿Qué le pasa?</Op>
        <Op icono="🪴" onClick={() => ir('maceta', { plantaId: planta.id })}>Le he cambiado la maceta</Op>
        <Op icono="🌱" disabled={ocupado} onClick={() => hacer('abono', () => 'Abonada. Apuntado.')}>La he abonado</Op>
        <Op icono="➕" sub="Con su nombre, su foto y su riego" disabled={ocupado} onClick={async () => { setOcupado(true); setFallo(''); try { otra(await s.otraIgual(planta)); } catch (e) { console.error('[otra]', e.message); setFallo(NO_GUARDADO); setOcupado(false); } }}>Tengo otra igual</Op>
        <Op icono="📅" sub="Todo lo que le has hecho, por días" onClick={() => document.getElementById('historia')?.scrollIntoView({ behavior: 'smooth' })}>Su historia</Op>
      </div>
      <Historial s={s} planta={planta}/>
      {especie && <><h2>Lo que le gusta</h2><LoQueLeGusta e={especie}/></>}
      <button className="suave" style={{ marginTop: 20 }} onClick={() => ir('baja', { plantaId: planta.id })}>Ya no la tengo</button>
    </>
  );
}

const PARA_MACETA = ['maceta', 'tierra'];
export function CambioMaceta({ s, planta, listo, tienda, verProducto }) {
  const [fallo, setFallo] = useState('');
  const poner = async (respuesta) => { try { await s.responder(planta, 'maceta', { respuesta }); listo(); } catch (e) { setFallo(porQue(e)); } };
  return (
    <>
      <h1>Cambio de maceta</h1><p className="ayuda">Elige una solo un poco más ancha: de dos a cuatro centímetros más. Pon tierra nueva y riégala al terminar.</p>{fallo && <p className="dis-error" role="alert">{fallo}</p>}
      <h2>Ya está. ¿Cómo es la nueva?</h2>
      <div className="mp-ops"><Op onClick={() => poner('pequena')} sub="Hasta 12 cm de ancho">Pequeña</Op><Op onClick={() => poner('mediana')} sub="De 13 a 24 cm">Mediana</Op><Op onClick={() => poner('grande')} sub="Más de 24 cm">Grande</Op><Op onClick={() => poner('suelo')} sub="Sin maceta">Está en el suelo del jardín</Op></div>
      <Remedios s={s} planta={planta} necesita={PARA_MACETA} verProducto={verProducto}/>
      <button className="suave" style={{ marginTop: 14 }} onClick={tienda}>Ver macetas en la tienda</button>
    </>
  );
}

export function Baja({ s, planta, listo }) {
  const [fallo, setFallo] = useState('');
  const poner = async (respuesta) => { try { await s.responder(planta, 'baja', { respuesta }); listo(); } catch (e) { setFallo(porQue(e)); } };
  return (
    <>
      <h1>¿Qué ha pasado?</h1><p className="ayuda">Quitamos {planta.nombre} de {s.compartida ? 'la lista de casa' : 'tu lista'}. Contarlo nos ayuda a aconsejar mejor.</p>{fallo && <p className="dis-error" role="alert">{fallo}</p>}
      <div className="mp-ops"><Op icono="🥀" onClick={() => poner('muerta')}>Se ha muerto</Op><Op icono="🎁" onClick={() => poner('regalada')}>La he regalado</Op><Op icono="👋" onClick={() => poner('otra')}>Otra cosa</Op></div>
    </>
  );
}
