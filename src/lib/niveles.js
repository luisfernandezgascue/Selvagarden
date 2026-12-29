// Los niveles del club: desde qué consumo y con qué descuento. Es el único sitio de la app donde se cambian.
// La base de datos tiene los suyos: el descuento en «descuento_de_nivel» y los umbrales en «update_nivel_lealtad». Han de coincidir.
export const NIVELES = {
  sin_nivel:  { label: 'Sin nivel',  emoji: '',   descuento: 0, desde: 0,    color: '#888' },
  alhambra:   { label: 'Alhambra',   emoji: '🥉', descuento: 3, desde: 200,  color: '#A0785A' },
  versailles: { label: 'Versailles', emoji: '🥈', descuento: 5, desde: 600,  color: '#8A8A8A' },
  babilonia:  { label: 'Babilonia',  emoji: '🥇', descuento: 8, desde: 1500, color: '#B8956A' },
};
const ORDEN = Object.keys(NIVELES);

export const nivelInfo = (nivel) => NIVELES[nivel] || NIVELES.sin_nivel;
/** Cómo se escribe en la ficha del cliente en la caja. */
export const textoDescuento = (nivel) => { const d = nivelInfo(nivel).descuento; return d ? `${d}% descuento` : 'Sin descuento'; };

export function levelProgress(consumo) {
  const c = consumo || 0;
  const i = Math.max(ORDEN.filter((n) => c >= NIVELES[n].desde).length - 1, 0); const current = ORDEN[i]; const next = ORDEN[i + 1] || null;
  if (!next) return { pct: 1, current, next: null, nextAt: null, remaining: 0 };
  const nextAt = NIVELES[next].desde; const base = NIVELES[current].desde;
  return { pct: Math.max(c - base, 0) / (nextAt - base), current, next, nextAt, remaining: nextAt - c };
}
