// Lectura del catálogo etiquetado. Sirve con el cliente de la app y con el del servidor.
export async function leerCatalogoDiseno(supabase) {
  const [e, t] = await Promise.all([
    supabase.from('especies').select('slug, nombre, botanico, luz, frio, agua, seguridad, funciones, tamano, nota'),
    supabase.from('producto_etiquetas').select('tipo, especie, lugares, estilo, diametro_cm, litros, m2, producto:products(id, sku, nombre, color, talla, precio_venta, imagen_url, activo)'),
  ]);
  const error = e.error || t.error;
  if (error) throw new Error(error.message);
  const productos = t.data.filter((x) => x.producto?.activo && Number(x.producto.precio_venta) > 0)
    .map(({ producto, ...x }) => ({ ...x, ...producto, precio_venta: Number(producto.precio_venta), diametro_cm: Number(x.diametro_cm) || null, litros: Number(x.litros) || null, m2: Number(x.m2) || null }));
  return { especies: e.data, productos };
}
