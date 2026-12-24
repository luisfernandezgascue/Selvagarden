import { nombreProducto, detalleProducto } from './producto.js';

const PENDIENTE = 'selva_producto_pendiente';
export const esId = (s) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s || '');

/** Lo que se envía al compartir. El enlace es público: quien lo recibe ve el producto sin tener cuenta. */
export function datosCompartir(product, origen) {
  const nombre = [nombreProducto(product), detalleProducto(product)].filter(Boolean).join(' · ');
  return { title: `${nombreProducto(product)} · Selva Garden`, text: `Mira lo que he visto en Selva Garden: ${nombre}`, url: `${origen}/p/${product.id}` };
}

/** Abre el menú de compartir del teléfono; si no existe, copia el enlace. */
export async function compartirProducto(product) {
  const datos = datosCompartir(product, window.location.origin);
  if (navigator.share) {
    try { await navigator.share(datos); return 'compartido'; } catch (e) { if (e?.name === 'AbortError') return 'cancelado'; }
  }
  try { await navigator.clipboard.writeText(datos.url); return 'copiado'; } catch { return 'error'; }
}

/** «Ver en la app» llega como /?producto=…: se guarda por si antes hay que iniciar sesión. */
export function guardarProductoPendiente() {
  try {
    const id = new URLSearchParams(window.location.search).get('producto');
    if (!esId(id)) return;
    sessionStorage.setItem(PENDIENTE, id);
    window.history.replaceState(null, '', window.location.pathname);
  } catch { /* sin almacenamiento: se abre la app sin más */ }
}

export function sacarProductoPendiente() {
  try {
    const id = sessionStorage.getItem(PENDIENTE);
    sessionStorage.removeItem(PENDIENTE);
    return esId(id) ? id : null;
  } catch { return null; }
}
