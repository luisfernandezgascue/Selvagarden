import { nombreProducto } from './producto.js';

// Operaciones del carrito, sin pantalla ni red, para poder probarlas.
export const MAX_UNIDADES = 99;
const CLAVE = 'selva_carrito';

const limitar = (n) => Math.min(MAX_UNIDADES, Math.max(1, Math.round(n) || 1));

export function anadir(carrito, product, unidades = 1) {
  const ya = carrito.find((i) => i.product.id === product.id);
  if (!ya) return [...carrito, { product, quantity: limitar(unidades) }];
  return carrito.map((i) => (i === ya ? { product, quantity: limitar(i.quantity + unidades) } : i));
}

export const quitar = (carrito, id) => carrito.filter((i) => i.product.id !== id);

export function cambiarUnidades(carrito, id, unidades) {
  if (unidades <= 0) return quitar(carrito, id);
  return carrito.map((i) => (i.product.id === id ? { ...i, quantity: limitar(unidades) } : i));
}

export const contar = (carrito) => carrito.reduce((s, i) => s + i.quantity, 0);

export function totalCarrito(carrito, descuentoPct = 0) {
  return carrito.reduce((s, i) => s + (Number(i.product.precio_venta) || 0) * (1 - descuentoPct / 100) * i.quantity, 0);
}

/** Guarda en el teléfono solo lo necesario para pintar el carrito, y a nombre de su cliente. */
export function guardarCarrito(almacen, clienteId, carrito) {
  try {
    const items = carrito.map(({ product: p, quantity }) => ({
      quantity,
      product: { id: p.id, nombre: p.nombre, color: p.color, talla: p.talla, precio_venta: p.precio_venta, imagen_url: p.imagen_url },
    }));
    almacen.setItem(CLAVE, JSON.stringify({ v: 1, clienteId, items }));
  } catch { /* sin espacio o en navegación privada: el carrito sigue en memoria */ }
}

export function cargarCarrito(almacen, clienteId) {
  try {
    const d = JSON.parse(almacen.getItem(CLAVE));
    if (d?.v !== 1 || d.clienteId !== clienteId || !Array.isArray(d.items)) return [];
    return d.items.filter((i) => i?.product?.id).map((i) => ({ product: i.product, quantity: limitar(i.quantity) }));
  } catch { return []; }
}

/** Pone al día precio y disponibilidad con el catálogo actual, y explica qué ha cambiado. */
export function ponerAlDia(carrito, vivos) {
  const porId = new Map(vivos.filter((p) => p.activo !== false).map((p) => [p.id, p]));
  const avisos = [];
  const nuevo = [];
  for (const i of carrito) {
    const p = porId.get(i.product.id);
    if (!p) { avisos.push(`${nombreProducto(i.product)} ya no está disponible y lo hemos quitado.`); continue; }
    if (Number(p.precio_venta) !== Number(i.product.precio_venta)) avisos.push(`${nombreProducto(p)} ha cambiado de precio.`);
    nuevo.push({ ...i, product: { ...i.product, ...p } });
  }
  return { carrito: nuevo, avisos };
}
