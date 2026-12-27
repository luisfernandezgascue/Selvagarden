import { useEffect, useState } from 'react';
import { useCustomer } from '../context/CustomerContext';
import { fotoProducto, siFalla } from '../lib/foto-producto';
import { detalleProducto } from '../lib/producto';
import { euros } from '../lib/precio';
import { nombreRemedio, remediosPara } from '../lib/remedios';
import { leerRemedios } from '../lib/remedios-datos';

/** «Por si te hace falta»: uno o dos productos nuestros que ayudan a hacer lo que se acaba de aconsejar. Si no hay ninguno adecuado, no sale nada. */
export default function Remedios({ s, planta, especie, necesita, verProducto }) {
  const { addToCart, setCartOpen, cart, discount } = useCustomer(); const [productos, setProductos] = useState(null);
  const pide = necesita?.length > 0;
  useEffect(() => { let vivo = true; if (pide) leerRemedios().then((p) => vivo && setProductos(p)).catch((e) => console.error('[remedios]', e.message)); return () => { vivo = false; }; }, [pide]);
  const ctx = planta ? s.contexto(planta) : {};
  const lista = productos ? remediosPara(necesita, productos, { ...ctx, especie: ctx.especie || especie, planta, hoy: s.hoy }) : [];
  if (!lista.length) return null;
  return (
    <section className="mp-remedios" aria-label="Productos que te pueden ayudar">
      <h2>Por si te hace falta</h2><p className="ayuda">Si ya lo tienes en casa, no compres nada.</p>
      {lista.map(({ necesidad, motivo, producto: p }) => {
        const dentro = cart.some((i) => i.product.id === p.id); const nombre = nombreRemedio(p);
        return (
          <div key={necesidad} className="mp-remedio">
            <button className="ver" onClick={() => verProducto(p)} aria-label={`Ver ${nombre}`}>
              <img src={fotoProducto(p)} onError={siFalla(p)} alt=""/>
              <span><b>{nombre}</b>{detalleProducto(p) && <small>{detalleProducto(p)}</small>}<small>{motivo}</small><strong>{euros((p.precio_venta || 0) * (1 - discount / 100))}</strong></span>
            </button>
            {dentro ? <button className="poner ya" onClick={() => setCartOpen(true)}>Ver carrito</button> : <button className="poner" onClick={() => addToCart(p)} aria-label={`Añadir ${nombre} al carrito`}>Añadir</button>}
          </div>
        );
      })}
    </section>
  );
}
