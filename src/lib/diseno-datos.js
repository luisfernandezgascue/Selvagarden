// Lectura del catálogo etiquetado. Sirve con el cliente de la app y con el del servidor.
export async function leerCatalogoDiseno(supabase) {
  const [e, t] = await Promise.all([
    supabase.from('especies').select('slug, nombre, botanico, luz, frio, agua, seguridad, funciones, tamano, nota').eq('solo_cuidados', false),
    supabase.from('producto_etiquetas').select('tipo, especie, lugares, estilo, diametro_cm, largo_cm, ancho_cm, alto_cm, litros, m2, cubre, admite_luz, visual, tono, producto:products(id, sku, nombre, descripcion, color, talla, precio_venta, imagen_url, activo)'),
  ]);
  const error = e.error || t.error;
  if (error) throw new Error(error.message);
  const productos = t.data.filter((x) => x.producto?.activo && Number(x.producto.precio_venta) > 0)
    .map(({ producto, ...x }) => ({ ...x, ...producto, precio_venta: Number(producto.precio_venta), ...Object.fromEntries(['diametro_cm', 'largo_cm', 'ancho_cm', 'alto_cm', 'litros', 'm2', 'cubre'].map((k) => [k, Number(x[k]) || null])) }));
  return { especies: e.data, productos };
}
