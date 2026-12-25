// En qué colecciones de la tienda online entra un producto nuevo, según su subfamilia en Supabase.
const C = (n) => `gid://shopify/Collection/${n}`;
const PLANTAS = C(699816542540), FLORES = C(699816608076), JARDIN = C(699816640844), DECORACION = C(699816706380), MASCOTAS = C(699816771916);
const ARREGLOS = C(699830698316), AROMATERAPIA = C(699830763852), TEMPORADA = C(699841511756), FOLLAJE = C(699841544524), INTERIOR = C(699841577292);
const EXTERIOR = C(699841610060), MACETAS = C(699841642828), SUSTRATOS = C(699841741132), HERRAMIENTAS = C(699841773900), ACCESORIOS = C(699841806668);

const MACETA = [JARDIN, DECORACION, MACETAS], ARREGLO = [FLORES, ARREGLOS], ACCESORIO = [DECORACION, ACCESORIOS];
const POR_SUBFAMILIA = {
  interior: [PLANTAS, INTERIOR], exterior: [PLANTAS, EXTERIOR],
  'flores-cortadas': [FLORES, TEMPORADA], follaje: [FLORES, FOLLAJE],
  ramos: ARREGLO, ramilletes: ARREGLO, box: ARREGLO, 'centro-mesa': ARREGLO, funerarios: ARREGLO, 'plantas-arregladas': [PLANTAS, ARREGLOS],
  herstera: MACETA, barro: MACETA, plastico: MACETA, cestas: MACETA,
  sustratos: [JARDIN, SUSTRATOS], vitaminas: [JARDIN, SUSTRATOS], riego: [JARDIN, HERRAMIENTAS], herramientas: [JARDIN, HERRAMIENTAS],
  suelos: [JARDIN], fumigacion: [JARDIN], ornamental: [JARDIN, ...ACCESORIO],
  packaging: ACCESORIO, pinateria: ACCESORIO, miscelaneos: ACCESORIO,
  aromaterapia: [DECORACION, AROMATERAPIA], // velas o difusores: se afina a mano
  mascotas: [MASCOTAS],
};
export const coleccionesDe = (slug) => (Object.hasOwn(POR_SUBFAMILIA, slug ?? '') ? POR_SUBFAMILIA[slug] : []);

/** El aviso de Supabase trae el identificador de la subfamilia; aquí se busca su nombre. Si no se puede, devuelve null. */
export async function subfamiliaDe(id, { url, clave, pedir = fetch }) {
  if (!id || !url || !clave) return null;
  try {
    const res = await pedir(`${url}/rest/v1/product_subfamilies?id=eq.${encodeURIComponent(id)}&select=slug`, { headers: { apikey: clave, Authorization: `Bearer ${clave}` } });
    return res.ok ? (await res.json())[0]?.slug ?? null : null;
  } catch { return null; }
}
