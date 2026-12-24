// La foto del producto y, mientras no la haya, un dibujo de lo que es. Nunca una foto de otra cosa.
const TONO = { AN: '#3E4246', NE: '#2E2E2E', BL: '#F1EEE7', GR: '#9A9A98', TE: '#C0714A', VE: '#7F9A5B', NA: '#C79A66' };
const HOJA = '#4F8059'; const oscuro = (h) => `#${[1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.78).toString(16).padStart(2, '0')).join('')}`;
const mata = (x, y, r) => `<g fill="${HOJA}"><ellipse cx="${x}" cy="${y}" rx="${r * 0.42}" ry="${r}"/><ellipse cx="${x - r * 0.55}" cy="${y + r * 0.25}" rx="${r * 0.34}" ry="${r * 0.8}" transform="rotate(-28 ${x - r * 0.55} ${y + r * 0.25})"/><ellipse cx="${x + r * 0.55}" cy="${y + r * 0.25}" rx="${r * 0.34}" ry="${r * 0.8}" transform="rotate(28 ${x + r * 0.55} ${y + r * 0.25})"/></g>`;

/** Dibujo sencillo según el tipo de producto, que se saca de su código. */
export function dibujoProducto(p) {
  const sku = p?.sku || ''; const t = TONO[p?.color] || '#C0714A'; const o = oscuro(t); const talla = p?.talla || '';
  let d;
  if (/^4-LU-402[45]/.test(sku)) d = '<rect x="60" y="190" width="280" height="20" rx="10" fill="#FFE2A0"/><rect x="60" y="190" width="280" height="8" rx="4" fill="#C9CEC9"/><ellipse cx="200" cy="245" rx="150" ry="26" fill="#FFE9B8" opacity=".7"/>';
  else if (/^4/.test(sku) && /^J/.test(talla)) d = `${[95, 150, 205, 260, 305].map((x) => mata(x, 165, 38)).join('')}<rect x="60" y="195" width="280" height="${/XXL|30|50/.test(p?.nombre || '') ? 110 : 75}" rx="3" fill="${t}"/><rect x="60" y="195" width="280" height="9" rx="3" fill="${o}"/>`;
  else if (/^4/.test(sku) && /CUBE/i.test(p?.nombre || '')) d = `${mata(200, 135, 60)}<rect x="115" y="180" width="170" height="150" rx="3" fill="${t}"/><rect x="115" y="180" width="170" height="10" rx="3" fill="${o}"/>`;
  else if (/^4/.test(sku)) d = `${mata(200, 130, 58)}<path d="M115 180H285L262 325Q200 338 138 325Z" fill="${t}"/><rect x="107" y="172" width="186" height="26" rx="6" fill="${o}"/>`;
  else if (/^5-SL-5020/.test(sku)) d = `<rect x="70" y="150" width="260" height="120" rx="8" fill="#7FA66B"/>${Array.from({ length: 13 }, (_, i) => `<path d="M${82 + i * 19} 152l5-22 6 22z" fill="#6A9356"/>`).join('')}<circle cx="330" cy="210" r="60" fill="#8DB378"/><circle cx="330" cy="210" r="38" fill="none" stroke="#6A9356" stroke-width="7"/><circle cx="330" cy="210" r="14" fill="#6A9356"/>`;
  else if (/^5-SL-5021/.test(sku)) d = `<rect x="90" y="100" width="220" height="220" rx="6" fill="#8A6238"/>${Array.from({ length: 6 }, (_, i) => `<rect x="${97 + i * 35}" y="107" width="30" height="206" rx="2" fill="#C79A66"/>`).join('')}`;
  else if (/^5-SL-5022/.test(sku)) d = `<g fill="#E9E5DB" stroke="#BDB7A8" stroke-width="3">${[[130, 265, 38], [200, 275, 44], [270, 262, 40], [165, 215, 36], [235, 212, 38], [200, 168, 32]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.74}"/>`).join('')}</g>`;
  else if (/^5-RI/.test(sku)) d = `<path d="M70 130H330" stroke="#3A3A3A" stroke-width="13" stroke-linecap="round"/>${[120, 200, 280].map((x) => `<path d="M${x} 136v46" stroke="#3A3A3A" stroke-width="7"/><path d="M${x} 196c-14 20-17 27-17 35a17 17 0 0 0 34 0c0-8-3-15-17-35z" fill="#7FB3CF"/>`).join('')}`;
  else if (/^5-SU/.test(sku)) d = '<path d="M115 95H285L300 325Q200 340 100 325Z" fill="#2D5A3D"/><path d="M115 95H285L282 118H118Z" fill="#234A31"/><ellipse cx="200" cy="215" rx="52" ry="52" fill="#F5F0E8"/>' + mata(200, 212, 30);
  else d = `${mata(200, 175, 82)}<path d="M140 232H260L246 330Q200 340 154 330Z" fill="#C0714A"/><rect x="132" y="224" width="136" height="22" rx="5" fill="#A75F3C"/>`;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#EEF1EA"/>${d}</svg>`)}`;
}

/** Foto de banco libre: enseña el tipo de planta o material, no la unidad exacta que se vende. */
export const esOrientativa = (p) => /^https:\/\/images\.pexels\.com\//.test(p?.imagen_url || '');
export const fotoProducto = (p) => p?.imagen_url || dibujoProducto(p);
/** Para onError: si la foto no carga, el dibujo. */
export const siFalla = (p) => (e) => { e.target.onerror = null; e.target.src = dibujoProducto(p); };
