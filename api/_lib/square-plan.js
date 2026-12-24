// Decide qué hay que cambiar en Square a partir de los productos de Supabase.
// No llama a ningún servicio: recibe datos y devuelve un plan. Así se puede probar entero.
//
// Regla: el código (SKU) manda. Si ya existe en Square se actualiza ese artículo;
// solo se crea lo que no existe, y nunca se borra nada.

const limpio = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const clave = (sku) => limpio(sku).toUpperCase();

export function nombreEnCaja(p) {
  return [p.nombre, p.color !== '00' ? p.color : '', p.talla].map(limpio).filter(Boolean).join(' ') || 'Producto';
}

const centimos = (p) => Math.round(Number(p.precio_venta || 0) * 100);
const enCaja = (p) => p.activo === true && p.sync_pos === true;
const escapar = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const textoActual = (d) => limpio(d.description_plaintext ?? d.description);

/** Índice del catálogo: código → variaciones que lo usan, e identificador → artículo. */
export function indexar(items) {
  const porCodigo = new Map();
  const porId = new Map();
  for (const item of items) {
    if (item.is_deleted) continue;
    porId.set(item.id, item);
    for (const variacion of item.item_data?.variations || []) {
      const k = clave(variacion.item_variation_data?.sku);
      if (!k) continue;
      if (!porCodigo.has(k)) porCodigo.set(k, []);
      porCodigo.get(k).push({ item, variacion });
    }
  }
  return { porCodigo, porId };
}

function sinCamposDeSoloLectura(o) {
  const { created_at, updated_at, is_deleted, ...resto } = o;
  for (const datos of [resto.item_data, resto.item_variation_data]) delete datos?.channels;
  return resto;
}

/** Copia del artículo de Square con solo nombre, descripción, precio y código cambiados. */
function conCambios(item, variacionId, p) {
  const nuevo = structuredClone(item);
  const d = nuevo.item_data;
  const v = d.variations.find((x) => x.id === variacionId).item_variation_data;
  const cambios = [];

  // Si en Square agruparon varias tallas en un artículo, su nombre y su texto son de ese grupo.
  if (d.variations.length === 1) {
    if (d.name !== nombreEnCaja(p)) { d.name = nombreEnCaja(p); cambios.push('nombre'); }
    const texto = limpio(p.descripcion);
    if (texto && texto !== textoActual(d)) {
      d.description_html = `<p>${escapar(texto)}</p>`;
      cambios.push('descripción');
    }
  }
  delete d.description;            // Square los genera a partir de description_html
  delete d.description_plaintext;

  if (v.price_money?.amount !== centimos(p) || v.pricing_type !== 'FIXED_PRICING') {
    v.pricing_type = 'FIXED_PRICING';
    v.price_money = { amount: centimos(p), currency: 'EUR' };
    cambios.push('precio');
  }
  if (limpio(v.sku) !== limpio(p.sku)) { v.sku = limpio(p.sku); cambios.push('código'); }

  const objeto = sinCamposDeSoloLectura(nuevo);
  objeto.item_data.variations = objeto.item_data.variations.map(sinCamposDeSoloLectura);
  return { objeto, cambios };
}

function articuloNuevo(p) {
  const id = limpio(p.sku).replace(/[^A-Za-z0-9]/g, '_');
  return {
    type: 'ITEM',
    id: `#item_${id}`,
    present_at_all_locations: true,
    item_data: {
      name: nombreEnCaja(p),
      ...(limpio(p.descripcion) ? { description_html: `<p>${escapar(limpio(p.descripcion))}</p>` } : {}),
      variations: [{
        type: 'ITEM_VARIATION',
        id: `#var_${id}`,
        present_at_all_locations: true,
        item_variation_data: {
          item_id: `#item_${id}`,
          name: limpio(p.talla) || 'Regular',
          pricing_type: 'FIXED_PRICING',
          price_money: { amount: centimos(p), currency: 'EUR' },
          sku: limpio(p.sku),
        },
      }],
    },
  };
}

/** Enlace guardado en Supabase. bc_item_id es donde se guardaba antes de tener columna propia. */
export const enlaceProducto = (p) => p.square_item_id ?? p.bc_item_id ?? null;

/**
 * @returns {{crear, actualizar, iguales, enlaces, desactivados, soloEnSquare, avisos}}
 * enlaces: los que hay que guardar en Supabase porque han cambiado.
 */
export function planificarProductos(productos, items) {
  const { porCodigo, porId } = indexar(items);
  const plan = { crear: [], actualizar: [], iguales: [], enlaces: [], desactivados: [], soloEnSquare: [], avisos: [] };
  const codigosNuestros = new Set(productos.map((p) => clave(p.sku)).filter(Boolean));
  const usados = new Set();

  for (const p of productos) {
    const sku = limpio(p.sku);
    const enlace = enlaceProducto(p);
    const candidatos = sku ? porCodigo.get(clave(sku)) || [] : [];

    if (!enCaja(p)) {
      for (const c of candidatos) usados.add(c.item.id);
      if (candidatos.length) plan.desactivados.push({ sku, nombre: nombreEnCaja(p) });
      continue;
    }
    if (!sku) { plan.avisos.push(`${nombreEnCaja(p)}: no tiene código, no se envía a caja`); continue; }
    for (const c of candidatos) usados.add(c.item.id);
    if (!(centimos(p) > 0)) { plan.avisos.push(`${sku}: no tiene precio, no se toca en caja`); continue; }

    let elegido = null;
    if (candidatos.length === 1) {
      elegido = candidatos[0];
    } else if (candidatos.length > 1) {
      elegido = candidatos.find((c) => c.item.id === enlace) || null;
      plan.avisos.push(`${sku}: repetido ${candidatos.length} veces en Square; ${elegido ? 'se usa el enlazado' : 'ninguno está enlazado, no se toca'}`);
      if (!elegido) continue;
    } else if (porId.has(enlace)) {
      // El código cambió en Supabase: se sigue usando el artículo enlazado, si no es de otro producto.
      const item = porId.get(enlace);
      const v = item.item_data?.variations || [];
      if (v.length === 1 && !codigosNuestros.has(clave(v[0].item_variation_data?.sku))) {
        elegido = { item, variacion: v[0] };
        usados.add(item.id);
      }
    }

    if (!elegido) { plan.crear.push({ producto: p, objeto: articuloNuevo(p) }); continue; }

    if (elegido.variacion.item_variation_data?.location_overrides?.some((o) => o.price_money)) {
      plan.avisos.push(`${sku}: tiene un precio propio para una tienda en Square, y ese es el que cobra la caja`);
    }
    const { objeto, cambios } = conCambios(elegido.item, elegido.variacion.id, p);
    if (cambios.length) plan.actualizar.push({ producto: p, objeto, cambios });
    else plan.iguales.push({ sku });
    if (p.square_item_id !== elegido.item.id) plan.enlaces.push({ id: p.id, square_item_id: elegido.item.id });
  }

  // Dos productos nuestros dentro del mismo artículo de Square: se juntan en un solo envío.
  plan.actualizar = juntarPorArticulo(plan.actualizar);

  for (const [id, item] of porId) {
    if (!usados.has(id)) plan.soloEnSquare.push({ id, nombre: item.item_data?.name });
  }
  return plan;
}

function juntarPorArticulo(lista) {
  const porArticulo = new Map();
  for (const a of lista) {
    const ya = porArticulo.get(a.objeto.id);
    if (!ya) { porArticulo.set(a.objeto.id, { ...a }); continue; }
    const cambiada = a.objeto.item_data.variations.find((v) => limpio(v.item_variation_data.sku) === limpio(a.producto.sku));
    ya.objeto.item_data.variations = ya.objeto.item_data.variations.map((v) => (v.id === cambiada.id ? cambiada : v));
    ya.cambios = [...new Set([...ya.cambios, ...a.cambios])];
  }
  return [...porArticulo.values()];
}
