const COLORES = {
  BL: 'Blanco', AM: 'Amarillo', VE: 'Verde', MO: 'Morado', LI: 'Lila', NA: 'Natural',
  NE: 'Negro', GR: 'Gris', TE: 'Terracota', KR: 'Kraft', MX: 'Variado',
};

/** «PALMA ARECA» → «Palma areca» */
export const nombreProducto = (p) => {
  const n = (p?.nombre || '').trim();
  return (n.charAt(0).toUpperCase() + n.slice(1).toLowerCase()).replace(/ (xs|s|m|l|xl)$/, (t) => t.toUpperCase()); // «Herstera XL»
};

/** Color y tamaño en palabras. Los códigos internos (00, ST…) no se enseñan al cliente. */
export function detalleProducto(p) {
  const maceta = /^P(\d+)$/.exec(p?.talla || '');
  return [COLORES[p?.color], maceta && `Maceta de ${maceta[1]} cm`].filter(Boolean).join(' · ');
}

/** Subfamilias que de verdad tienen productos en una familia, en su orden. */
export function subfamiliasDe(products, familia) {
  const vistas = new Map();
  for (const { subfamily: s } of products) {
    if (s?.slug && s.family?.slug === familia && !vistas.has(s.slug)) vistas.set(s.slug, { slug: s.slug, nombre: s.nombre, orden: s.orden ?? 99 });
  }
  return [...vistas.values()].sort((a, b) => a.orden - b.orden);
}
