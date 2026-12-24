const COLORES = {
  BL: 'Blanco', AM: 'Amarillo', VE: 'Verde', MO: 'Morado', LI: 'Lila', NA: 'Natural',
  NE: 'Negro', GR: 'Gris', AN: 'Antracita', TE: 'Terracota', KR: 'Kraft', MX: 'Variado',
};

/** «PALMA ARECA» → «Palma areca» */
export const nombreProducto = (p) => {
  const n = (p?.nombre || '').trim();
  if (n !== n.toUpperCase()) return n; // ya viene bien escrito
  return (n.charAt(0).toUpperCase() + n.slice(1).toLowerCase()).replace(/ (xs|s|m|l|xl)$/, (t) => t.toUpperCase()); // «Herstera XL»
};

/** Color y tamaño en palabras. Los códigos internos (00, ST…) no se enseñan al cliente. */
export function detalleProducto(p) {
  const [, forma, cm] = /^([PJL])(\d+)$/.exec(p?.talla || '') || [];
  return [COLORES[p?.color], forma && (forma === 'P' ? `Maceta de ${cm} cm` : `${cm} cm`)].filter(Boolean).join(' · ');
}

/** Subfamilias que de verdad tienen productos en una familia, en su orden. */
export function subfamiliasDe(products, familia) {
  const vistas = new Map();
  for (const { subfamily: s } of products) {
    if (s?.slug && s.family?.slug === familia && !vistas.has(s.slug)) vistas.set(s.slug, { slug: s.slug, nombre: s.nombre, orden: s.orden ?? 99 });
  }
  return [...vistas.values()].sort((a, b) => a.orden - b.orden);
}
