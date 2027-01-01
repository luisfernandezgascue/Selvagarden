import { useState, useEffect, Component } from 'react';
import { supabase } from './lib/supabase';
import { getOrCreateCustomer } from './lib/auth';
import { isAdmin } from './lib/admin';
import { CustomerProvider, useCustomer } from './context/CustomerContext';
import { OnboardWelcome, OnboardSignup, OnboardLogin, OnboardCardReady } from './screens/Onboarding';
import Home from './screens/Home';
import Tienda from './screens/Tienda';
import MiSelva from './screens/MiSelva';
import MiTarjeta from './screens/MiTarjeta';
import Yo from './screens/Yo';
import Producto from './screens/Producto';
import Calculadora from './screens/Calculadora';
import Cart from './screens/Cart';
import Favoritos from './screens/Favoritos';
import Disena from './screens/Disena';
import Jardines from './screens/Jardines';
import FotosIA from './screens/FotosIA';
import RegalosCumpleanos from './screens/Cumpleanos';
import Jardineria from './screens/Jardineria';
import AgendaJardin from './screens/AgendaJardin';
import Proyectos from './screens/Proyectos';
import ConfigJardin from './screens/ConfigJardin';
import Jornada from './screens/Jornada';
import Avisos from './screens/Avisos';
import { fetchProductsByIds } from './lib/db';
import { guardarProductoPendiente, sacarProductoPendiente } from './lib/compartir';
import { guardarInvitacion, olvidarInvitacion, verInvitacion } from './lib/casa-datos';

guardarProductoPendiente();
// Invitación a una casa (/#casa=CÓDIGO): se guarda, porque antes puede haber que crear la cuenta.
const recogerInvitacion = () => { if (!guardarInvitacion(localStorage, window.location.hash)) return false; window.history.replaceState(null, '', '/'); return true; };
recogerInvitacion();
// Si se abre tocando un aviso, se entra directamente en lo que dice: Mi Selva, la cita del jardinero o la agenda del equipo.
const VISTAS_AVISO = ['jardineria', 'agenda', 'jornada'];
const IR = new URLSearchParams(window.location.search).get('ir'); const DESDE_AVISO = IR === 'selva' || VISTAS_AVISO.includes(IR);
if (DESDE_AVISO) window.history.replaceState(null, '', '/');

class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(e) { return { error: e }; }
  componentDidCatch(e, i) { console.error('[ErrorBoundary]', e, i); }
  render() {
    if (this.state.error) return (
      <div style={{ minHeight:'var(--alto)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', background:'#F5F0E8', padding:32, textAlign:'center' }}>
        <p style={{ fontFamily:'serif', fontSize:22, color:'#2D5A3D', marginBottom:12 }}>Selva Garden</p>
        <p style={{ fontSize:14, color:'#888', marginBottom:20 }}>Algo salió mal. Por favor recarga la página.</p>
        <button onClick={() => window.location.reload()} style={{ background:'#2D5A3D', color:'#fff', border:'none', borderRadius:22, padding:'12px 24px', fontSize:14, cursor:'pointer' }}>Recargar</button>
        <details style={{ marginTop:24, fontSize:11, color:'#aaa', maxWidth:320 }}>
          <summary style={{ cursor:'pointer' }}>Detalles</summary>
          <pre style={{ marginTop:8, textAlign:'left', whiteSpace:'pre-wrap', wordBreak:'break-all' }}>{this.state.error.message}</pre>
        </details>
      </div>
    );
    return this.props.children;
  }
}

function LoadingScreen() {
  return (
    <div style={{ minHeight:'var(--alto)', display:'flex', alignItems:'center', justifyContent:'center', background:'#F5F0E8' }}>
      <div style={{ textAlign:'center' }}>
        <div style={{ width:48, height:48, borderRadius:'50%', border:'3px solid #E8F0EA', borderTopColor:'#2D5A3D', animation:'spinSlow 0.8s linear infinite', margin:'0 auto 16px' }}/>
        <img src="/brand/logo-horizontal.png" alt="Selva Garden" className="loading-logo"/>
      </div>
    </div>
  );
}

function AppInner() {
  const [authChecked, setAuthChecked] = useState(false);
  const [view, setView] = useState('onboard1');
  const [tab, setTab] = useState(IR === 'selva' ? 'selva' : 'home');
  const [toque, setToque] = useState(0); // cada aviso tocado vuelve a cargar Mi Selva
  const [destino, setDestino] = useState(null); // a qué parte de Mi Selva se entra directamente
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [encima, setEncima] = useState(null); // producto abierto desde Mi Selva: va por encima, para no perder el diagnóstico
  const [proyecto, setProyecto] = useState(null); // el que se abre desde una cita; vacío, la lista
  const [vuelta, setVuelta] = useState(null); // a qué pantalla se vuelve desde Notificaciones
  const [volverAFavoritos, setVolverAFavoritos] = useState(false);
  const { customer, setCustomer, cartOpen, setCartOpen, favOpen, setFavOpen } = useCustomer();

  useEffect(() => {
    if (!supabase) { setAuthChecked(true); return; }

    supabase.auth.getSession().then(({ data }) => {
      if (data?.session?.user) handleUser(data.session.user);
      else setAuthChecked(true);
    }).catch(() => setAuthChecked(true));

    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session?.user) handleUser(session.user);
      else { setCustomer(null); setView('onboard1'); setAuthChecked(true); }
    });
    return () => data?.subscription?.unsubscribe();
  }, []);

  async function handleUser(user) {
    try {
      const { customer: c, isNew } = await getOrCreateCustomer(user);
      setCustomer(c);
      // Al volver de otra app (por ejemplo, tras compartir) se avisa otra vez de la sesión: no mover de pantalla.
      setView(v => (v.startsWith('onboard') ? (VISTAS_AVISO.includes(IR) ? IR : c.es_jardinero && !isAdmin(c) ? 'jornada' : isNew ? 'onboard3' : 'main') : v));
    } catch (e) {
      console.error('Auth error:', e);
      setView(v => (v.startsWith('onboard') ? 'main' : v));
    } finally {
      setAuthChecked(true);
    }
  }

  // Aviso tocado con la app ya abierta.
  useEffect(() => {
    const oir = (e) => { if (VISTAS_AVISO.includes(e.data?.ir)) { setEncima(null); setCartOpen(false); setFavOpen(false); setView((v) => (v.startsWith('onboard') ? v : e.data.ir)); setToque((n) => n + 1); return; } if (e.data?.ir !== 'selva') return; setView((v) => (v.startsWith('onboard') ? v : 'main')); setTab('selva'); setDestino(null); setEncima(null); setCartOpen(false); setFavOpen(false); setToque((n) => n + 1); };
    navigator.serviceWorker?.addEventListener('message', oir);
    return () => navigator.serviceWorker?.removeEventListener('message', oir);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Producto abierto desde un enlace compartido, una vez dentro de la app.
  useEffect(() => {
    if (view !== 'main' || !customer?.id) return;
    const id = sacarProductoPendiente();
    if (id) fetchProductsByIds([id]).then(([p]) => { if (p) { setSelectedProduct(p); setView('product'); } });
  }, [view, customer?.id]);

  // Invitación a una casa, una vez dentro. Se enseña una sola vez; el código a mano sigue sirviendo.
  useEffect(() => {
    const ir = () => {
      const codigo = view === 'main' && customer?.id && verInvitacion(localStorage); if (!codigo) return;
      olvidarInvitacion(localStorage); setEncima(null); setCartOpen(false); setFavOpen(false); setTab('selva'); setDestino({ id: 'entrar', codigo }); setToque((n) => n + 1);
    };
    ir();
    const oir = () => { if (recogerInvitacion()) ir(); }; // el enlace, con la app ya abierta
    window.addEventListener('hashchange', oir); return () => window.removeEventListener('hashchange', oir);
  }, [view, customer?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!authChecked) return <LoadingScreen/>;

  const goTab = (t, dentro = null) => { setVolverAFavoritos(false); setView('main'); setTab(t); setDestino(dentro); };
  const goProduct = (product) => { setSelectedProduct(product); setView('product'); };
  const goBack = () => { setView('main'); if (volverAFavoritos) { setVolverAFavoritos(false); setFavOpen(true); } };

  if (view === 'calc') return (
    <div className="calc-shell">
      <button className="calc-back-btn" onClick={goBack}>← Volver a la app</button>
      <Calculadora onBack={goBack}/>
    </div>
  );

  let content;
  if      (view === 'onboard1')      content = <OnboardWelcome invitado={Boolean(verInvitacion(localStorage))} onNext={() => setView('onboard2')} onLogin={() => setView('onboard-login')}/>;
  else if (view === 'onboard2')      content = <OnboardSignup onBack={() => setView('onboard1')}/>;
  else if (view === 'onboard-login') content = <OnboardLogin onBack={() => setView('onboard1')}/>;
  else if (view === 'onboard3')      content = <OnboardCardReady customer={customer} onNext={() => setView('main')}/>;
  else if (view === 'disena')        content = <Disena onClose={() => goTab('selva')}/>;
  else if (view === 'jardines')      content = <Jardines onClose={() => goTab('me')}/>;
  else if (view === 'fotos-ia')      content = <FotosIA onClose={() => goTab('me')}/>;
  else if (view === 'jardineria')    content = <Jardineria key={toque} onClose={() => goTab('selva')}/>;
  else if (view === 'agenda')        content = <AgendaJardin key={toque} onClose={() => goTab('me')} onConfig={() => setView('config-jardin')} onProyectos={(id) => { setProyecto(id); setView('proyectos'); }}/>;
  else if (view === 'proyectos')     content = <Proyectos inicial={proyecto} onClose={() => setView('agenda')}/>;
  else if (view === 'config-jardin') content = <ConfigJardin onClose={() => setView('agenda')}/>;
  else if (view === 'jornada')       content = <Jornada key={toque} onCliente={() => goTab('home')} onAvisos={() => { setVuelta('jornada'); setView('avisos'); }}/>;
  else if (view === 'cumpleanos')    content = <RegalosCumpleanos onClose={() => goTab('me')}/>;
  else if (view === 'avisos')        content = <Avisos onClose={() => { if (vuelta) { setView(vuelta); setVuelta(null); } else goTab('me'); }}/>;
  else if (view === 'product')       content = <Producto product={selectedProduct} onBack={goBack} onProduct={goProduct}/>;
  else {
    if (tab === 'home')  content = <Home  onTab={goTab} onProduct={goProduct}/>;
    if (tab === 'shop')  content = <Tienda onTab={goTab} onProduct={goProduct}/>;
    if (tab === 'selva') content = <MiSelva key={toque} onTab={goTab} destino={destino} verProducto={setEncima} onDisena={() => setView('disena')} onJardineria={() => setView('jardineria')}/>;
    if (tab === 'card')  content = <MiTarjeta onTab={goTab}/>;
    if (tab === 'me')    content = <Yo onTab={goTab} onJardines={() => setView('jardines')} onFotosIA={() => setView('fotos-ia')} onCumpleanos={() => setView('cumpleanos')} onAgenda={() => setView('agenda')} onJornada={() => setView('jornada')} onAvisos={() => setView('avisos')}/>;
  }

  return (
    <>
      <div className="app-shell">{content}</div>
      {encima && view === 'main' && tab === 'selva' && <div className="app-shell capa-carrito"><Producto product={encima} onBack={() => setEncima(null)} onProduct={setEncima}/></div>}
      {favOpen && <div className="app-shell capa-carrito"><Favoritos
        onClose={() => setFavOpen(false)}
        onProduct={(p) => { setFavOpen(false); setVolverAFavoritos(true); goProduct(p); }}
        onTienda={() => { setFavOpen(false); goTab('shop'); }}
      /></div>}
      {cartOpen && <div className="app-shell capa-carrito"><Cart onClose={() => setCartOpen(false)}/></div>}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CustomerProvider>
        <AppInner/>
      </CustomerProvider>
    </ErrorBoundary>
  );
}
