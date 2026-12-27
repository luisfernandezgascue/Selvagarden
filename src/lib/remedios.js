import { nombreProducto } from './producto.js';

// Del diagnóstico al producto. La guía o la IA dicen qué necesita la planta (una palabra de esta lista);
// el producto lo eligen estas reglas entre lo que hay en el catálogo. La IA nunca nombra ni inventa productos.
export const NECESIDADES = {
  tierra: 'Tierra nueva, para cambiar la que tiene',
  drenaje: 'Mezclada con la tierra, evita que se encharque',
  maceta: 'Un poco más ancha que la suya',
  poda: 'Para cortar limpio, sin desgarrar',
  riego: 'Para regar despacio y sin encharcar',
  abono: 'Úsalo como diga su etiqueta',
};
export const MAX_NECESIDADES = 2;
const enLista = (n) => Object.hasOwn(NECESIDADES, n);

/** Lo que se le pide a la IA al final de su respuesta. */
export const PEDIR_NECESITA = `- Acaba con una línea aparte que empiece por «NECESITA:» y lleve, como mucho, ${MAX_NECESIDADES} palabras de esta lista, separadas por comas: ${Object.keys(NECESIDADES).join(', ')}. Solo lo imprescindible para resolver el problema principal de esta planta, no para el cuidado de siempre: «riego» solo si le falta agua; «poda» solo si hay partes enfermas o secas que cortar. Escribe «NECESITA: nada» si la planta está sana, si el problema son bichos, si no estás seguro o si no hay una planta. El cliente no ve esa línea.`;

/** Separa el texto que lee el cliente de esa última línea. Lo que no esté en la lista se descarta. */
export function separarNecesita(texto) {
  const necesita = [];
  const result = texto.split('\n').filter((l) => {
    const m = /^\W*NECESITA\s*:(.*)$/.exec(l); if (!m) return true;
    necesita.push(...m[1].toLowerCase().split(/[^a-zñáéíóú]+/).filter(enLista)); return false;
  }).join('\n').trim();
  return { result, necesita: [...new Set(necesita)].slice(0, MAX_NECESIDADES) };
}

/** Insecticidas, fungicidas y parecidos no se proponen nunca, vengan como vengan etiquetados (registro ROPO, tarea G03). */
export const esFitosanitario = (p) => /^\d+-FU-/.test(p.sku || '') || /fitosanit|fumiga/i.test(p.subfamily?.slug || '')
  || /insect|fungici|acarici|herbici|plaguici|pesticid|molusqui|antiparasit|raticid|anticochinilla|antipulg|neem|jab[oó]n pot[aá]sico|azufre|sulfato de cobre|caldo bordel/i.test(`${p.nombre || ''} ${p.descripcion || ''}`);

/** «SUSTRATO U» o «FERTILIQ» no le dicen nada al cliente: si la descripción es corta, es mejor nombre. */
export const nombreRemedio = (p) => (p.tipo !== 'maceta' && p.descripcion && p.descripcion.length <= 45 ? p.descripcion.replace(/\s*(\d+)\s*(ml|kg|g|l)\b\.?/i, (_, n, u) => `, ${n} ${u.toLowerCase() === 'l' ? 'L' : u.toLowerCase()}`) : nombreProducto(p));

const CRASAS = ['aloe', 'cactus', 'echeveria', 'jade', 'kalanchoe', 'siempreviva', 'sansevieria'];
const MACETA_SIGUIENTE = { pequena: [13, 17] }; // cm. De las demás no sabemos la medida justa, y una maceta demasiado grande pudre las raíces
const precio = (p) => Number(p.precio_venta) || 0;
const barato = (a, b) => precio(a) - precio(b) || String(a.id).localeCompare(String(b.id));
const porNombre = (exp) => (productos) => productos.filter((p) => exp.test(p.nombre || '')).sort(barato)[0];

const ELEGIR = {
  poda: porNombre(/^tijeras?\b/i),
  riego: porNombre(/^regadera/i),
  drenaje: porNombre(/^perlita/i),
  tierra(productos, { planta, especie, zona }) {
    const estilo = CRASAS.includes(especie?.slug) ? 'cactus' : 'universal';
    const litros = ['grande', 'suelo'].includes(planta?.maceta) ? (zona?.fuera ? 50 : 20) : 5;
    return productos.filter((p) => p.tipo === 'sustrato' && p.estilo === estilo && p.litros > 0)
      .sort((a, b) => Math.abs(a.litros - litros) - Math.abs(b.litros - litros) || barato(a, b))[0];
  },
  maceta(productos, { planta, zona }) {
    const [min, max] = MACETA_SIGUIENTE[planta?.maceta] || []; if (!min) return undefined;
    return productos.filter((p) => p.tipo === 'maceta' && p.estilo !== 'cesta' && p.diametro_cm >= min && p.diametro_cm <= max
      && (!zona || zona.fuera || p.lugares?.includes('interior'))).sort(barato)[0];
  },
  abono(productos, { planta, especie, hoy }) {
    if (planta?.estado && planta.estado !== 'bien') return undefined; // a una planta enferma no se la abona
    const mes = Number(hoy?.slice(5, 7)); const [de, a] = especie?.abono_cada ? [especie.abono_desde, especie.abono_hasta] : [3, 9];
    if (!(de <= a ? mes >= de && mes <= a : mes >= de || mes <= a)) return undefined;
    return productos.filter((p) => p.tipo === 'abono').sort((x, y) => (y.estilo === 'liquido') - (x.estilo === 'liquido') || barato(x, y))[0];
  },
};

/** Un producto por necesidad, o ninguno si no tenemos el adecuado. `ctx`: planta, especie, zona y hoy; todo puede faltar menos hoy. */
export function remediosPara(necesita, productos, ctx) {
  const validos = (productos || []).filter((p) => p.activo !== false && precio(p) > 0 && !esFitosanitario(p));
  return (necesita || []).filter(enLista).slice(0, MAX_NECESIDADES)
    .map((n) => ({ necesidad: n, motivo: NECESIDADES[n], producto: ELEGIR[n](validos, ctx || {}) })).filter((r) => r.producto);
}
