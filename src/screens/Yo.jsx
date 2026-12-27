import { useState, useEffect } from 'react';
import { Phone, TabBar, SectionHeader, iconBtn } from '../components';
import { Icon } from '../icons';
import { euros } from '../lib/precio';
import { signOut } from '../lib/auth';
import { puedeAvisos } from '../lib/avisos';
import { useCustomer, nivelInfo } from '../context/CustomerContext';
import { fetchOrders } from '../lib/db';
import { isAdmin as checkAdmin } from '../lib/admin';
import { TIENDA_ONLINE } from '../lib/contacto';
import { supabase } from '../lib/supabase';
import { resumirSincronizacion } from '../lib/sincronizacion';

function Stat({ n, lbl, gold }) {
  return (
    <div>
      <p style={{ fontFamily: 'var(--font-serif)', fontSize: 22, fontWeight: 600, color: gold ? '#B8956A' : '#2D5A3D', lineHeight: 1 }}>{n}</p>
      <p style={{ fontSize: 10, color: '#6B5A3A', marginTop: 4, letterSpacing: '0.04em' }}>{lbl}</p>
    </div>
  );
}

function MenuRow({ icon, text, sub, onClick }) {
  return (
    <button onClick={onClick} style={{ background: '#fff', border: '1px solid var(--c-line)', borderRadius: 12, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left', width: '100%' }}>
      <div style={{ width: 34, height: 34, borderRadius: 10, background: '#E8F0EA', color: '#2D5A3D', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</div>
      <div style={{ flex: 1 }}>
        <p style={{ fontSize: 13, fontWeight: 600 }}>{text}</p>
        {sub && <p style={{ fontSize: 10, color: '#888', marginTop: 1 }}>{sub}</p>}
      </div>
      <Icon.Chevron size={14}/>
    </button>
  );
}

// En la base de datos, un pedido devuelto entero queda como «cancelado».
const textoEstado = (o) => (!(o.devuelto > 0) ? o.estado : o.estado === 'cancelado' ? 'devuelto' : `devueltos ${euros(o.devuelto)}`);

/** La historia de la marca. Texto aprobado: claude/Historia_Marca_Selva.md, apartado A4. No añadir datos. */
function Historia() {
  const [abierta, setAbierta] = useState(false);
  return (
    <section aria-label="Nuestra historia" style={{ margin: '22px 14px 0', padding: '20px 20px 12px', background: '#fff', border: '1px solid var(--c-line)', borderRadius: 16 }}>
      <h2 className="h-serif" style={{ fontSize: 24, fontWeight: 600, lineHeight: 1.15, marginBottom: 8 }}>El nombre ya estaba en el apellido</h2>
      {!abierta && <p style={{ fontSize: 15, lineHeight: 1.5, color: 'var(--c-gray)' }}><em>Silva</em>, en latín, es bosque. Selva Garden lleva el apellido de una familia que lleva tres generaciones entre plantas.</p>}
      {abierta && <p style={{ fontSize: 15, lineHeight: 1.55, color: 'var(--c-gray)' }}><em>Silva</em>, en latín, quiere decir bosque. De ahí viene «selva» y de ahí viene Da Silva, el apellido de Gaby, cofundadora de Selva Garden. Su familia viene de Madeira, una isla donde la tierra se ha trabajado a mano durante generaciones, y ella es la tercera generación de una familia de garden centers. La empresa nace en 2026; el oficio viene de lejos. Plantas elegidas con criterio, flores que dicen lo que quieres decir y alguien que te enseña a cuidarlas, a precio de mercado.</p>}
      {abierta
        ? <a href={`${TIENDA_ONLINE}/pages/sobre-nosotros`} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, color: 'var(--c-green-dark)', fontSize: 15, fontWeight: 600 }}>Leer la historia completa</a>
        : <button aria-expanded="false" onClick={() => setAbierta(true)} style={{ minHeight: 44, padding: 0, background: 'none', border: 'none', color: 'var(--c-green-dark)', fontSize: 15, fontWeight: 600 }}>Conoce nuestra historia</button>}
    </section>
  );
}

function OrdersModal({ orders, onClose }) {
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, minHeight: 'var(--alto)', background: 'rgba(0,0,0,0.55)', zIndex: 100, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#F5F0E8', borderRadius: '20px 20px 0 0', padding: '24px 22px 36px', width: '100%', maxWidth: 430, maxHeight: '80vh', overflowY: 'auto' }}>
        <div style={{ width: 36, height: 4, borderRadius: 99, background: '#D0D0D0', margin: '0 auto 20px' }}/>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 22, fontWeight: 600, marginBottom: 16 }}>Mis pedidos</h3>
        {orders.length === 0 ? (
          <p style={{ fontSize: 13, color: '#888', textAlign: 'center', padding: '20px 0' }}>Aún no tienes pedidos</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {orders.map(order => (
              <div key={order.id} style={{ background: '#fff', borderRadius: 12, padding: '12px 14px', border: '1px solid var(--c-line)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>Pedido #{order.id?.slice(-6)?.toUpperCase()}</span>
                  <span style={{ fontSize: 11, color: order.estado === 'confirmado' ? '#3D7A55' : '#B8956A', fontWeight: 600 }}>{textoEstado(order)}</span>
                </div>
                <p style={{ fontSize: 11, color: '#888', marginBottom: 4 }}>{new Date(order.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                <p style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 600, color: '#2D5A3D' }}>{euros(order.total)}</p>
              </div>
            ))}
          </div>
        )}
        <button onClick={onClose} style={{ width: '100%', marginTop: 16, background: 'none', border: '1px solid var(--c-line)', borderRadius: 'var(--r-btn)', padding: '12px', fontSize: 13, color: '#888' }}>Cerrar</button>
      </div>
    </div>
  );
}

// Dos pasos: primero comprueba (no escribe nada) y solo después, si hay cambios, los aplica.
function SyncButton() {
  const [status, setStatus] = useState('idle'); // idle | loading | revisado | aplicado | error
  const [detail, setDetail] = useState('');
  const [pendientes, setPendientes] = useState(0);

  async function llamar(aplicar) {
    setStatus('loading');
    setDetail('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/sync-pos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
        body: JSON.stringify({ aplicar }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se ha podido conectar');
      const r = resumirSincronizacion(data);
      setDetail(r.texto);
      setPendientes(aplicar ? 0 : r.pendientes);
      setStatus(!data.ok ? 'error' : aplicar ? 'aplicado' : 'revisado');
    } catch (e) {
      setDetail(e.message);
      setPendientes(0);
      setStatus('error');
    }
  }

  const cargando = status === 'loading';
  const boton = { width: '100%', border: 'none', borderRadius: 12, padding: '12px 16px', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: cargando ? 0.7 : 1 };

  return (
    <div style={{ padding: '0 14px 4px' }}>
      <button onClick={() => llamar(false)} disabled={cargando} style={{ ...boton, background: '#2D5A3D', color: '#fff' }}>
        {cargando
          ? <div style={{ width: 16, height: 16, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.4)', borderTopColor: '#fff', animation: 'spinSlow 0.8s linear infinite' }}/>
          : <Icon.Sparkle size={16}/>
        }
        {cargando ? 'Un momento…' : 'Comprobar Square'}
      </button>
      {detail && (
        <pre role="status" style={{ fontSize: 12, color: status === 'error' ? '#C62828' : '#2D5A3D', marginTop: 8, lineHeight: 1.6, whiteSpace: 'pre-wrap', fontFamily: 'var(--font-sans)' }}>{detail}</pre>
      )}
      {status === 'revisado' && pendientes > 0 && (
        <button onClick={() => llamar(true)} style={{ ...boton, background: '#B8956A', color: '#fff', marginTop: 8 }}>
          Aplicar {pendientes} {pendientes === 1 ? 'cambio' : 'cambios'} en Square
        </button>
      )}
    </div>
  );
}

export default function Yo({ onTab, onJardines, onFotosIA, onAvisos }) {
  const { customer, favoritos, setFavOpen } = useCustomer();
  const [orders, setOrders] = useState([]);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [storeMode, setStoreMode] = useState(() => localStorage.getItem('storeMode') === 'true');
  const isAdmin = checkAdmin(customer);

  function toggleStoreMode() {
    const newVal = !storeMode;
    setStoreMode(newVal);
    localStorage.setItem('storeMode', String(newVal));
    window.dispatchEvent(new Event('storeModeChanged'));
  }

  const nombre = customer?.nombre || 'Mi perfil';
  const nivel = customer?.nivel_lealtad || 'sin_nivel';
  const puntos = customer?.puntos || 0;
  const info = nivelInfo(nivel);
  const nivelLabel = info.emoji ? `${info.emoji} ${info.label}` : info.label;

  useEffect(() => {
    if (customer?.id) fetchOrders(customer.id).then(setOrders);
  }, [customer?.id]);

  const refCode = customer?.numero_socio || customer?.id?.slice(0, 8) || '—';
  const shareLink = `selvagarden.vercel.app/ref/${refCode}`;

  function handleShare() {
    const url = `https://${shareLink}`;
    if (navigator.share) {
      navigator.share({ title: 'Selva Garden', text: '10% OFF en tu primera compra', url }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(url);
      alert('Link copiado al portapapeles');
    }
  }

  const referidosCount = 0;
  const conversionCount = 0;
  const comision = 0;

  return (
    <Phone>
      <div className="scroll">
        <div style={{ padding: '8px 18px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button onClick={handleShare} style={{ background: 'none', border: 'none' }}><Icon.Share size={20}/></button>
          <span style={{ fontSize: 11, color: '#888', letterSpacing: '0.14em', fontWeight: 600 }}>YO</span>
          <button style={{ background: 'none', border: 'none' }}><Icon.Settings size={20}/></button>
        </div>

        {/* Profile */}
        <div style={{ padding: '18px 18px 8px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 64, height: 64, borderRadius: '50%', overflow: 'hidden', background: '#E8F0EA', border: '2px solid #fff', boxShadow: '0 4px 14px rgba(45,90,61,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {customer?.avatar_url
              ? <img src={customer.avatar_url} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
              : <span style={{ fontFamily: 'var(--font-serif)', fontSize: 26, fontWeight: 600, color: '#2D5A3D' }}>{nombre[0]}</span>
            }
          </div>
          <div style={{ flex: 1 }}>
            <h2 className="h-serif" style={{ fontSize: 22, fontWeight: 600 }}>{nombre}</h2>
            <p style={{ fontSize: 12, color: '#888', marginTop: 1 }}>{nivelLabel} · {puntos} pts</p>
          </div>
          <button style={{ ...iconBtn, color: '#1A1A1A' }}><Icon.Chevron size={14}/></button>
        </div>

        {/* Échale Tierra — only if has orders */}
        {orders.length > 0 ? (
          <div style={{ margin: '14px 14px 0', padding: '20px 18px', background: 'linear-gradient(135deg, #F5EDD8 0%, #FBF6ED 70%)', border: '1px solid rgba(184,149,106,0.2)', borderRadius: 18, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', right: -25, top: -25, width: 120, height: 120, borderRadius: '50%', background: 'radial-gradient(circle, rgba(184,149,106,0.22), transparent 70%)' }}/>
            <p className="eyebrow" style={{ color: '#B8956A', marginBottom: 6, position: 'relative' }}>Programa de referidos</p>
            <h3 className="h-serif" style={{ fontSize: 24, fontWeight: 600, marginBottom: 6, position: 'relative' }}>
              <span style={{ fontStyle: 'italic' }}>Échale Tierra</span>
            </h3>
            <p style={{ fontSize: 12, color: '#6B5A3A', lineHeight: 1.45, marginBottom: 14, position: 'relative' }}>
              Comparte tu link. Tus amigos llevan 10% OFF, tú llevas <b>15% en comisión</b>.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 14, position: 'relative' }}>
              <Stat n={referidosCount} lbl="Referidos"/>
              <Stat n={conversionCount} lbl="Conversiones"/>
              <Stat n={euros(comision)} lbl="Comisión" gold/>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', background: 'rgba(255,255,255,0.7)', borderRadius: 12, padding: '9px 12px', border: '1px dashed rgba(184,149,106,0.3)', position: 'relative' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: '#2D5A3D', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shareLink}</span>
              <button onClick={handleShare} style={{ background: '#2D5A3D', color: '#F5EDD8', border: 'none', borderRadius: 18, padding: '6px 12px', fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Icon.Share size={12}/> Compartir
              </button>
            </div>
          </div>
        ) : (
          <div style={{ margin: '14px 14px 0', padding: '16px 18px', background: '#F0FAF5', border: '1px solid rgba(45,106,79,0.15)', borderRadius: 16 }}>
            <p className="eyebrow" style={{ color: '#3D7A55', marginBottom: 6 }}>Programa de referidos</p>
            <p style={{ fontSize: 12, color: '#4A4A4A', lineHeight: 1.5, marginBottom: 12 }}>Haz tu primera compra para desbloquear el programa de referidos y ganar comisiones.</p>
            <button onClick={() => onTab?.('shop')} style={{ background: '#2D5A3D', color: '#fff', border: 'none', borderRadius: 'var(--r-btn)', padding: '10px 18px', fontSize: 12, fontWeight: 600 }}>Ver tienda →</button>
          </div>
        )}

        <SectionHeader title="Mi cuenta"/>
        <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <MenuRow
            icon={<Icon.Cart/>}
            text="Mis pedidos"
            sub={orders.length > 0 ? `${orders.length} pedido${orders.length !== 1 ? 's' : ''}` : 'Sin pedidos aún'}
            onClick={() => setOrdersOpen(true)}
          />
          <MenuRow
            icon={<Icon.Heart/>}
            text="Favoritos"
            sub={favoritos.length ? `${favoritos.length} ${favoritos.length === 1 ? 'guardado' : 'guardados'}` : 'Lo que guardas con el corazón'}
            onClick={() => setFavOpen(true)}
          />
          <MenuRow icon={<Icon.Sparkle/>} text="Mis beneficios" sub={`${nivelLabel} activo`}/>
          <MenuRow icon={<Icon.Card/>} text="Wallet digital" sub="Tarjeta Selva Garden" onClick={() => onTab?.('card')}/>
          <MenuRow icon={<Icon.Bell/>} text="Notificaciones" sub={puedeAvisos(customer) ? 'Avisos de tus plantas' : undefined} onClick={puedeAvisos(customer) ? onAvisos : undefined}/>
          <MenuRow icon={<Icon.Settings/>} text="Ajustes y privacidad"/>
        </div>

        {isAdmin && (
          <>
            <SectionHeader title="Administración"/>
            <div style={{ padding: '0 14px 8px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                onClick={onJardines}
                style={{ width: '100%', background: '#fff', border: '1px solid var(--c-line)', borderRadius: 12, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}
              >
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#E8F0EA', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>🌿</div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 13, fontWeight: 600 }}>Diseños de jardín</p>
                  <p style={{ fontSize: 10, color: '#888', marginTop: 1 }}>Cuántos se hacen, qué cuestan y quién compra después</p>
                </div>
                <Icon.Chevron size={14}/>
              </button>
              <button
                onClick={onFotosIA}
                style={{ width: '100%', background: '#fff', border: '1px solid var(--c-line)', borderRadius: 12, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}
              >
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#E8F0EA', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>📸</div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 13, fontWeight: 600 }}>Fotos con IA</p>
                  <p style={{ fontSize: 10, color: '#888', marginTop: 1 }}>Cuántas se hacen, qué cuestan y botón para pararlas</p>
                </div>
                <Icon.Chevron size={14}/>
              </button>
              <button
                onClick={() => window.open('/etiquetas', '_blank')}
                style={{ width: '100%', background: '#fff', border: '1px solid var(--c-line)', borderRadius: 12, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}
              >
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#FBF6ED', color: '#B8956A', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>🏷️</div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 13, fontWeight: 600 }}>Ver etiquetas</p>
                  <p style={{ fontSize: 10, color: '#888', marginTop: 1 }}>Habladores y etiquetas de anaquel</p>
                </div>
                <Icon.Chevron size={14}/>
              </button>
              <button
                onClick={() => window.open('/presupuestos', '_blank')}
                style={{ width: '100%', background: '#fff', border: '1px solid var(--c-line)', borderRadius: 12, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left' }}
              >
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#E8F0EA', color: '#2D5A3D', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>📋</div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 13, fontWeight: 600 }}>Ver presupuestos</p>
                  <p style={{ fontSize: 10, color: '#888', marginTop: 1 }}>Cotizaciones enviadas a clientes</p>
                </div>
                <Icon.Chevron size={14}/>
              </button>
            </div>
            <SyncButton/>
            {/* Store Mode toggle */}
            <div style={{ padding: '8px 14px 4px' }}>
              <button
                onClick={toggleStoreMode}
                style={{
                  width: '100%', border: storeMode ? 'none' : '1px solid #2D5A3D',
                  background: storeMode ? '#2D5A3D' : '#fff',
                  color: storeMode ? '#fff' : '#2D5A3D',
                  borderRadius: 12, padding: '12px 16px',
                  fontSize: 13, fontWeight: 600,
                  display: 'flex', alignItems: 'center', gap: 10,
                  transition: 'background .2s',
                }}
              >
                {storeMode ? (
                  <>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#4CAF50', boxShadow: '0 0 0 3px rgba(76,175,80,0.3)', animation: 'storePulse 1.5s ease-in-out infinite', flexShrink: 0 }}/>
                    ✅ Modo Tienda Activo
                  </>
                ) : (
                  <>
                    <span style={{ fontSize: 16 }}>🏪</span>
                    Activar Modo Tienda
                  </>
                )}
              </button>
            </div>
          </>
        )}

        <Historia/>
        <div style={{ padding: '22px 18px 24px', textAlign: 'center' }}>
          <button onClick={signOut} style={{ background: 'none', border: 'none', color: '#B8956A', fontSize: 12, fontWeight: 600 }}>Cerrar sesión</button>
          <p style={{ fontSize: 10, color: '#BBB', marginTop: 14 }}>Selva Garden · v2.5.0</p>
        </div>
      </div>

      <TabBar active="me" onChange={onTab}/>

      {ordersOpen && <OrdersModal orders={orders} onClose={() => setOrdersOpen(false)}/>}
    </Phone>
  );
}
