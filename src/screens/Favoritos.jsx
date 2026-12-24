import { useState, useEffect } from 'react';
import { Phone, CartBar, HeartButton } from '../components';
import { Icon } from '../icons';
import { useCustomer } from '../context/CustomerContext';
import { fetchProductsByIds } from '../lib/db';
import { euros } from '../lib/precio';
import { nombreProducto, detalleProducto } from '../lib/producto';

const FALLBACK_IMG = 'https://picsum.photos/seed/plant/400/400';

export default function Favoritos({ onClose, onProduct, onTienda }) {
  const { favoritos, addToCart, discount } = useCustomer();
  const [products, setProducts] = useState(null);

  // Se cargan al abrir; los que se quitan desaparecen por el filtro de abajo.
  useEffect(() => { fetchProductsByIds(favoritos).then(setProducts); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const lista = favoritos.map(id => products?.find(p => p.id === id)).filter(Boolean);

  return (
    <Phone>
      <div style={{ flexShrink: 0, padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--c-line-soft)' }}>
        <button onClick={onClose} style={{ background: 'none', border: 'none', display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: '#1A1A1A', fontWeight: 500 }}>
          <Icon.ArrowLeft size={18}/> Volver
        </button>
        <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.12em', color: '#1A1A1A' }}>FAVORITOS</span>
        <span style={{ fontSize: 12, color: '#6B6B6B' }}>{products ? `${lista.length} ${lista.length === 1 ? 'guardado' : 'guardados'}` : ''}</span>
      </div>

      <div className="scroll" style={{ padding: '14px 14px 24px' }}>
        {products && lista.length === 0 && (
          <div style={{ textAlign: 'center', padding: '70px 24px' }}>
            <div style={{ color: '#B8956A', display: 'flex', justifyContent: 'center', marginBottom: 14 }}><Icon.Heart size={40}/></div>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 600, color: '#2D5A3D', marginBottom: 8 }}>Aún no has guardado nada</h2>
            <p style={{ fontSize: 14, color: '#4A4A4A', lineHeight: 1.5, marginBottom: 22 }}>Toca el corazón de un producto y lo tendrás aquí para cuando quieras.</p>
            <button onClick={onTienda} style={{ background: '#2D5A3D', color: '#fff', border: 'none', borderRadius: 'var(--r-btn)', padding: '13px 28px', fontSize: 14, fontWeight: 600 }}>Ir a la tienda</button>
          </div>
        )}

        {lista.map(p => (
          <div key={p.id} style={{ background: '#fff', borderRadius: 14, border: '1px solid var(--c-line-soft)', padding: 12, marginBottom: 10, display: 'flex', gap: 12, opacity: p.activo === false ? 0.65 : 1 }}>
            <button onClick={() => onProduct(p)} aria-label={`Ver ${nombreProducto(p)}`} style={{ width: 84, height: 84, padding: 0, border: 'none', borderRadius: 10, overflow: 'hidden', background: '#EDEBE3', flexShrink: 0 }}>
              <img src={p.imagen_url || FALLBACK_IMG} alt="" onError={e => { e.target.onerror = null; e.target.src = FALLBACK_IMG; }} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}/>
            </button>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div onClick={() => onProduct(p)} style={{ minWidth: 0 }}>
                  <p style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>{nombreProducto(p)}</p>
                  {detalleProducto(p) && <p style={{ fontSize: 12, color: '#6B5A3A', marginTop: 2 }}>{detalleProducto(p)}</p>}
                </div>
                <HeartButton product={p} style={{ width: 36, height: 36, margin: '-6px -6px 0 0', background: 'none', border: 'none', flexShrink: 0 }}/>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 8 }}>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 600, color: '#2D5A3D' }}>{euros((p.precio_venta || 0) * (1 - discount / 100))}</span>
                {p.activo === false
                  ? <span style={{ fontSize: 12, color: '#6B5A3A' }}>No disponible ahora</span>
                  : <button onClick={() => addToCart(p)} style={{ background: '#2D5A3D', color: '#fff', border: 'none', borderRadius: 'var(--r-btn)', padding: '9px 16px', fontSize: 13, fontWeight: 600 }}>Añadir</button>}
              </div>
            </div>
          </div>
        ))}
      </div>
      <CartBar/>
    </Phone>
  );
}
