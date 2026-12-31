// Hasta cuándo se mantiene el nivel: cuenta lo comprado en los últimos 12 meses. Las mismas reglas que «consumo_12_meses» en la base de datos.
import { NIVELES } from './niveles.js';

const DIA = 86_400_000;
const dia = (iso) => new Date(`${iso}T12:00:00Z`);
const texto = (d) => d.toISOString().slice(0, 10);
const enMadrid = (cuando) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(cuando));
/** El mismo día del año anterior. El 29 de febrero, el 28. */
export function haceUnAno(iso) { const [a, m, d] = iso.split('-').map(Number); return m === 2 && d === 29 ? `${a - 1}-02-28` : `${a - 1}-${iso.slice(5)}`; }
/** Primer día en que una compra deja de contar. */
function caduca(iso) { let d = +dia(iso) + 364 * DIA; while (haceUnAno(texto(new Date(d))) <= iso) d += DIA; return texto(new Date(d)); }

/** Solo compras cobradas, sin lo devuelto ni los pedidos de prueba. */
const cobradas = (pedidos) => (pedidos || []).filter((o) => o.square_payment_id && !o.prueba)
  .map((o) => ({ dia: enMadrid(o.created_at), importe: Number(o.total) - Number(o.devuelto || 0) })).filter((o) => o.importe > 0);

/** null si no tiene nivel o no se sabe. «hasta»: último día con el nivel si no compra más. «falta»: lo que hay que comprar antes para no bajar. */
export function mantieneNivel(pedidos, nivel, hoy = enMadrid(Date.now())) {
  const desde = NIVELES[nivel]?.desde; if (!desde) return null;
  const cuentan = cobradas(pedidos).filter((o) => o.dia >= haceUnAno(hoy)).sort((a, b) => a.dia.localeCompare(b.dia));
  let queda = cuentan.reduce((s, o) => s + Math.round(o.importe * 100), 0); if (queda < desde * 100) return null;
  for (let i = 0; i < cuentan.length; i++) {
    queda -= Math.round(cuentan[i].importe * 100);
    if (cuentan[i + 1]?.dia === cuentan[i].dia || queda >= desde * 100) continue;
    const baja = caduca(cuentan[i].dia);
    return { hasta: texto(new Date(+dia(baja) - DIA)), falta: (desde * 100 - queda) / 100, dias: Math.round((dia(baja) - dia(hoy)) / DIA) - 1 };
  }
  return null;
}
