// Varias plantas de la misma especie: cómo se llama cada una para no confundirlas.
const llano = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const DE = { salon: 'del', cocina: 'de la', dormitorio: 'del', bano: 'del', despacho: 'del', entrada: 'de la', terraza: 'de la', balcon: 'del', patio: 'del', jardin: 'del', pasillo: 'del', galeria: 'de la', habitacion: 'de la', comedor: 'del' };
/** «Potos del salón», «Potos de la terraza»; si el sitio tiene un nombre propio, «Potos, Casa de Ana». */
export function conSitio(base, sitio) {
  if (!sitio) return null; const de = DE[llano(sitio).split(' ')[0]];
  return de ? `${base} ${de} ${sitio.charAt(0).toLowerCase()}${sitio.slice(1)}` : `${base}, ${sitio}`;
}
const ocupado = (plantas, nombre, menos) => plantas.some((p) => p.id !== menos && llano(p.nombre) === llano(nombre));
const cortar = (t) => t.slice(0, 80).trim();
/** Un nombre que no use ya otra planta de la casa: «Potos», «Potos 2», «Potos 3»… */
export function nombreLibre(plantas, base, menos) { let n = cortar(base); for (let i = 2; ocupado(plantas, n, menos); i++) n = `${cortar(base).slice(0, 75)} ${i}`; return n; }

/** Las demás plantas de la casa que son de la misma especie; si no se sabe la especie, las que se llaman igual. */
export const iguales = (plantas, p) => (p ? plantas.filter((q) => q.id !== p.id && (p.especie ? q.especie === p.especie : !q.especie && llano(q.nombre) === llano(p.nombre))) : []);
/** Cómo llama la casa a esta especie, sin motes: el nombre de siempre, o el que usó al apuntarla («Malanga»). */
export function nombreComun(p, especie) { if (!especie) return p.nombre; return [especie.nombre, ...(especie.otros_nombres || [])].some((n) => llano(n) === llano(p.nombre)) ? p.nombre : especie.nombre; }
/** Todavía se llama como su especie («Potos», «Potos 2»): nadie le ha puesto nombre. */
export const sinMote = (p, especie) => { const base = nombreComun(p, especie); return llano(p.nombre) === llano(base) || (llano(p.nombre).startsWith(`${llano(base)} `) && /^\d+$/.test(llano(p.nombre).slice(llano(base).length + 1))); };
/** Ideas para distinguirla, todas libres y sin repetir. */
export function ideasDeNombre(plantas, p, especie, sitio) {
  const base = nombreComun(p, especie); const con = conSitio(base, sitio);
  return [...new Set([con && !ocupado(plantas, con, p.id) ? cortar(con) : null, nombreLibre(plantas, base, p.id)].filter(Boolean))];
}
/** La primera planta que se llama igual que otra: hay que ponerle nombre. Null si no hay ninguna. */
export const sinDistinguir = (plantas) => plantas.find((p, i) => plantas.findIndex((q) => llano(q.nombre) === llano(p.nombre)) < i) || null;
/** «Potos» dos veces en el mismo aviso se dice «Potos (2)». */
export const sinRepetir = (nombres) => [...new Set(nombres)].map((n) => { const veces = nombres.filter((x) => x === n).length; return veces > 1 ? `${n} (${veces})` : n; });
