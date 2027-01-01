import { useEffect, useRef, useState } from 'react';
import { Phone, TabBar } from '../components';
import { Icon } from '../icons';
import { useCustomer } from '../context/CustomerContext';
import { useSelva } from '../lib/useSelva';
import { Anadir, Baja, Buscador, CambiarEspecie, CambioMaceta, DondeVive, EditarZona, Ficha, Flores, Foto, Hoy, Lista, LoQueLeGusta } from './MisPlantas';
import { Guia, InspirarRamo } from './Guia';
import { CompraNueva, Entrar, EntradaCasa, Invitar, QuienVive, Repetidas, Salir } from './Casa';
import { Cuantas, Mote, PonerNombres } from './Varias';
import { puedeCompartir } from '../lib/casa';
import { puedeJardineria } from '../lib/servicios-datos';

const Cargando = () => <div className="mp-cargando" role="status" aria-label="Cargando"><i/></div>;

export default function MiSelva({ onTab, onDisena, onJardineria, destino, verProducto }) {
  const { customer } = useCustomer(); const s = useSelva();
  const [pila, setPila] = useState(destino ? [typeof destino === 'string' ? { id: destino } : destino] : []); // por dónde ha ido entrando, para poder volver
  const cuerpo = useRef(null); const v = pila[pila.length - 1] || { id: 'inicio' };
  const ir = (id, datos = {}) => setPila((p) => [...p, { id, ...datos }]); const volver = () => setPila((p) => p.slice(0, -1)); const inicio = () => setPila([]);
  useEffect(() => { cuerpo.current?.scrollTo?.(0, 0); }, [pila.length, v.id]);

  const planta = v.plantaId && s.plantas.find((p) => p.id === v.plantaId); const zona = v.zonaId && s.zonas.find((z) => z.id === v.zonaId);
  const nombre = customer?.nombre?.split(' ')[0]; const tienda = () => onTab('shop'); const invita = puedeCompartir(customer, s.casa);

  const pantallas = {
    ficha: () => planta && <Ficha s={s} planta={planta} ir={ir} otra={(p) => setPila([{ id: 'sitio', plantaId: p.id, nueva: true }])}/>,
    sitio: () => <DondeVive s={s} planta={planta} ir={ir} listo={() => (!v.nueva ? volver() : s.iguales(planta).length ? setPila([{ id: 'mote', plantaId: planta.id }]) : inicio())}/>,
    mote: () => planta && <Mote key={planta.id} s={s} planta={planta} listo={pila.length > 1 ? volver : inicio}/>,
    cual: () => planta && <CambiarEspecie key={planta.id} s={s} planta={planta} listo={volver}/>,
    cuantas: () => planta && <Cuantas s={s} planta={planta} listo={volver}/>,
    zona: () => zona && <EditarZona key={zona.id} s={s} zona={zona} listo={volver}/>,
    anadir: () => <Anadir s={s} listo={(p) => setPila([{ id: 'sitio', plantaId: p.id, nueva: true }])}/>,
    maceta: () => planta && <CambioMaceta s={s} planta={planta} listo={volver} tienda={tienda} verProducto={verProducto}/>,
    baja: () => planta && <Baja s={s} planta={planta} listo={inicio}/>,
    casa: () => <QuienVive s={s} ir={ir} invita={invita}/>,
    invitar: () => <Invitar s={s}/>,
    entrar: () => <Entrar s={s} codigo={v.codigo} listo={() => setPila([{ id: 'repetidas' }])} cancelar={inicio}/>,
    repetidas: () => <Repetidas s={s} listo={inicio}/>,
    salir: () => <Salir s={s} listo={inicio} cancelar={volver}/>,
    guia: () => <Guia key={v.plantaId || 'guia'} s={s} planta={planta} listo={volver} verProducto={verProducto}/>,
    ramo: () => <InspirarRamo s={s} tienda={tienda}/>,
    especies: () => <><h1>Guía de plantas</h1><p className="ayuda">Lo que le gusta a cada una.</p><Buscador s={s} elegir={(e) => ir('especie', { especie: e })}/></>,
    especie: () => <><div className="mp-portada"><Foto s={s} producto={s.fotos[v.especie.slug] || { nombre: v.especie.nombre }}/></div><h1>{v.especie.nombre}</h1><p className="ayuda" style={{ marginTop: 2 }}><i>{v.especie.botanico}</i></p><LoQueLeGusta e={v.especie}/>
      <button className="principal" style={{ marginTop: 18 }} onClick={async () => { try { const p = await s.nuevaPlanta({ nombre: v.especie.nombre, especie: v.especie.slug }); setPila([{ id: 'sitio', plantaId: p.id, nueva: true }]); } catch (e) { console.error('[guía]', e.message); } }}>La tengo: añadirla a mis plantas</button></>,
  };

  const contenido = v.id !== 'inicio' && !s.cargando && pantallas[v.id]?.();
  if (v.id !== 'inicio' && !s.cargando && !contenido) return <Phone><div className="dis"><div className="dis-cab"><button aria-label="Volver" onClick={inicio}><Icon.ArrowLeft size={22}/></button></div><div className="dis-cuerpo"><p className="ayuda">Esta planta ya no está en tu lista.</p></div></div><TabBar active="selva" onChange={(t) => (t === 'selva' ? inicio() : onTab(t))}/></Phone>;

  const diagnostico = <button className="mp-diag" onClick={() => ir('guia')}><i aria-hidden="true"><Icon.Camera size={22}/></i><span>¿Qué le pasa a mi planta?<small>Diagnóstico con foto o sin ella</small></span><Icon.Chevron size={18}/></button>;

  return (
    <Phone>
      <div className="dis">
        {v.id !== 'inicio' && <div className="dis-cab"><button aria-label="Volver" onClick={volver}><Icon.ArrowLeft size={22}/></button></div>}
        <div className="dis-cuerpo mp" ref={cuerpo} key={`${pila.length}-${v.id}`}>
          {s.cargando ? <Cargando/> : v.id !== 'inicio' ? contenido : (
            <>
              <h1>{nombre ? `Hola, ${nombre}` : 'Mi Selva'}</h1>
              {s.error && <p className="dis-error" role="alert" style={{ marginTop: 12 }}>{s.error} <button className="suave" onClick={s.cargar}>Probar otra vez</button></p>}
              {s.plantas.length > 0 && <Hoy s={s} ir={ir}>{diagnostico}</Hoy>}
              {!s.plantas.length && !s.error && <div className="mp-vacia"><b>Apunta tu primera planta</b><p>Te decimos cuándo mirarla y qué necesita. Da igual dónde la compraste.</p><button className="principal" onClick={() => ir('anadir')}>Añadir una planta</button>{!s.compartida && <button className="suave" onClick={() => ir('entrar')}>Tengo un código de otra casa</button>}</div>}
              <CompraNueva s={s}/>
              {!s.plantas.length && diagnostico}
              <PonerNombres s={s} ir={ir}/>
              {s.plantas.length > 0 && <Lista s={s} ir={ir}/>}
              <Flores s={s}/>
              {invita && <EntradaCasa s={s} ir={ir}/>}
              <div className="mp-titulo"><h2>Te ayudamos</h2></div>
              <div className="mp-ayudas">
                <button onClick={() => ir('especies')}><i aria-hidden="true">📖</i><b>Guía de plantas</b></button>
                <button onClick={() => ir('ramo')}><i aria-hidden="true">💐</i><b>Inspirar un ramo</b></button>
              </div>
              {puedeJardineria(customer) && <button className="mp-diag" onClick={onJardineria}><i aria-hidden="true" style={{ fontStyle: 'normal', fontSize: 22 }}>🧤</i><span>Un jardinero en tu casa<small>Pide una visita o un servicio y elige el día</small></span><Icon.Chevron size={18}/></button>}
              <button className="entrada-disena" onClick={onDisena}><b>Diseña tu terraza o jardín</b><span>Tres propuestas con plantas de verdad y su precio</span><i aria-hidden="true">🪴</i></button>
              {!invita && s.plantas.length > 0 && <button className="suave" style={{ marginTop: 10 }} onClick={() => ir('entrar')}>Tengo un código de otra casa</button>}
            </>
          )}
        </div>
      </div>
      <TabBar active="selva" onChange={(t) => (t === 'selva' ? inicio() : onTab(t))}/>
    </Phone>
  );
}
