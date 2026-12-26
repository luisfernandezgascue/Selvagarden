import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { leerFavoritos, cambiarFavorito } from '../lib/favoritos';
import { anadir, quitar, cambiarUnidades, contar, totalCarrito, guardarCarrito, cargarCarrito, ponerAlDia } from '../lib/carrito';

const CustomerContext = createContext(null);

export function nivelInfo(nivel) {
  const map = {
    sin_nivel:  { label: 'Sin nivel',  emoji: '',    descuento: 0,  color: '#888' },
    alhambra:   { label: 'Alhambra',   emoji: '🥉',  descuento: 5,  color: '#A0785A' },
    versailles: { label: 'Versailles', emoji: '🥈',  descuento: 10, color: '#8A8A8A' },
    babilonia:  { label: 'Babilonia',  emoji: '🥇',  descuento: 15, color: '#B8956A' },
  };
  return map[nivel] || map.sin_nivel;
}

export function levelProgress(consumo) {
  const c = consumo || 0;
  if (c < 200)  return { pct: c / 200,       current: 'sin_nivel',  next: 'alhambra',   nextAt: 200,  remaining: 200 - c };
  if (c < 600)  return { pct: (c-200) / 400, current: 'alhambra',   next: 'versailles', nextAt: 600,  remaining: 600 - c };
  if (c < 1500) return { pct: (c-600) / 900, current: 'versailles', next: 'babilonia',  nextAt: 1500, remaining: 1500 - c };
  return         { pct: 1,                   current: 'babilonia',  next: null,         nextAt: null, remaining: 0 };
}

export function calcNivel(consumo) {
  const c = consumo || 0;
  if (c >= 1500) return 'babilonia';
  if (c >= 600)  return 'versailles';
  if (c >= 200)  return 'alhambra';
  return 'sin_nivel';
}

export function CustomerProvider({ children }) {
  const [customer, setCustomer] = useState(null);
  const [cart, setCart] = useState([]);
  const [cartDe, setCartDe] = useState(null);       // de qué cliente es el carrito cargado
  const [cartOpen, setCartOpen] = useState(false);
  const [cartAvisos, setCartAvisos] = useState([]);
  const [anadidoEn, setAnadidoEn] = useState(0);    // para el «Añadido» de la barra
  const [favoritos, setFavoritos] = useState([]);   // ids, el más reciente primero
  const [favOpen, setFavOpen] = useState(false);
  const [pendientes, setPendientes] = useState(0);  // plantas que hoy necesitan algo: el punto naranja
  const [storeMode, setStoreMode] = useState(() => localStorage.getItem('storeMode') === 'true');

  useEffect(() => {
    const handler = () => setStoreMode(localStorage.getItem('storeMode') === 'true');
    window.addEventListener('storeModeChanged', handler);
    return () => window.removeEventListener('storeModeChanged', handler);
  }, []);

  const refreshCustomer = useCallback(async () => {
    if (!supabase || !customer?.id) return;
    const { data } = await supabase.from('customers').select('*').eq('id', customer.id).single();
    if (data) setCustomer(data);
  }, [customer?.id]);

  // El carrito se guarda en el teléfono: sobrevive a cerrar la app. Cada cliente ve solo el suyo.
  useEffect(() => {
    setCart(customer?.id ? cargarCarrito(localStorage, customer.id) : []);
    setCartDe(customer?.id || null);
    setCartAvisos([]);
  }, [customer?.id]);

  useEffect(() => {
    if (cartDe && cartDe === customer?.id) guardarCarrito(localStorage, cartDe, cart);
  }, [cart, cartDe, customer?.id]);

  // Al recuperarlo y al abrirlo se comprueban precio y disponibilidad.
  useEffect(() => {
    const ids = cart.map(i => i.product.id);
    if (!supabase || !cartDe || !ids.length) return;
    let vigente = true;
    supabase.from('products').select('id, nombre, color, talla, precio_venta, imagen_url, activo').in('id', ids)
      .then(({ data, error }) => {
        if (!vigente || error || !data) return;
        setCart(actual => ponerAlDia(actual.filter(i => ids.includes(i.product.id)), data).carrito
          .concat(actual.filter(i => !ids.includes(i.product.id))));
        const { avisos } = ponerAlDia(cart, data);
        if (avisos.length) setCartAvisos(avisos);
      });
    return () => { vigente = false; };
  }, [cartDe, cartOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Los avisos se leen al abrir el carrito y se borran al cerrarlo.
  useEffect(() => {
    if (cartOpen) return () => setCartAvisos([]);
  }, [cartOpen]);

  const addToCart = useCallback((product, qty = 1) => {
    setCart(prev => anadir(prev, product, qty));
    setAnadidoEn(Date.now());
  }, []);
  const removeFromCart = useCallback((productId) => setCart(prev => quitar(prev, productId)), []);
  const updateCartQty = useCallback((productId, qty) => setCart(prev => cambiarUnidades(prev, productId, qty)), []);

  useEffect(() => {
    let vigente = true;
    setFavoritos([]);
    leerFavoritos(customer?.id).then(ids => { if (vigente) setFavoritos(ids); });
    return () => { vigente = false; };
  }, [customer?.id]);

  // Cambia al momento en pantalla; si no se ha podido guardar, vuelve a como estaba.
  const toggleFavorito = useCallback(async (productId) => {
    const poner = !favoritos.includes(productId);
    const con = (p) => (lista) => (p ? [productId, ...lista.filter(id => id !== productId)] : lista.filter(id => id !== productId));
    setFavoritos(con(poner));
    if (!(await cambiarFavorito(customer?.id, productId, poner))) setFavoritos(con(!poner));
  }, [favoritos, customer?.id]);

  const discount = nivelInfo(customer?.nivel_lealtad).descuento;
  const cartCount = contar(cart);
  const cartTotal = totalCarrito(cart, discount);

  const checkout = useCallback(async () => {
    if (!supabase || !customer || cart.length === 0) return null;
    const disc = nivelInfo(customer.nivel_lealtad).descuento;

    const items = cart.map(i => ({
      product_id: i.product.id,
      nombre: i.product.nombre,
      precio_unit: i.product.precio_venta || 0,
      precio_final: parseFloat(((i.product.precio_venta || 0) * (1 - disc / 100)).toFixed(2)),
      cantidad: i.quantity,
    }));
    const total = parseFloat(items.reduce((s, i) => s + i.precio_final * i.cantidad, 0).toFixed(2));

    const { data: order, error } = await supabase
      .from('ordenes')
      .insert({ customer_id: customer.id, items, total, estado: 'confirmado' })
      .select().single();
    if (error) throw error;

    // Consumo, nivel y puntos los calcula el servidor cuando haya un pago; la app no puede escribirlos.
    await refreshCustomer();
    setCart([]);
    return order;
  }, [cart, customer, refreshCustomer]);

  return (
    <CustomerContext.Provider value={{
      customer, setCustomer,
      cart, cartCount, cartTotal,
      cartOpen, setCartOpen, cartAvisos, anadidoEn,
      addToCart, removeFromCart, updateCartQty,
      checkout, refreshCustomer,
      favoritos, toggleFavorito, favOpen, setFavOpen,
      pendientes, setPendientes,
      discount, storeMode,
    }}>
      {children}
    </CustomerContext.Provider>
  );
}

export function useCustomer() {
  return useContext(CustomerContext);
}
