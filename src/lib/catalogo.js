// Lo que la app pide de cada producto: solo lo que se enseña. Si una pantalla necesita un dato nuevo, se añade aquí.
export const CAMPOS_PRODUCTO = 'id, sku, nombre, descripcion, color, talla, precio_venta, imagen_url, activo, modo_aplicacion, subfamily_id';
export const PRODUCT_SELECT = `${CAMPOS_PRODUCTO}, subfamily:product_subfamilies(id, nombre, slug, codigo, orden, family:product_families(id, nombre, slug, codigo, orden))`;
const PAGINA = 1000; // la base de datos no devuelve más filas de una vez

/** Lee una consulta entera, por páginas. `consulta` tiene que llevar un orden sin empates, o se repetirían o faltarían filas. */
export async function leerTodo(consulta) {
  const filas = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await consulta().range(desde, desde + PAGINA - 1);
    if (error) throw new Error(error.message);
    filas.push(...(data || []));
    if ((data || []).length < PAGINA) return filas;
  }
}

export const leerCatalogo = (db, campos = PRODUCT_SELECT) => leerTodo(() => db.from('products').select(campos).eq('activo', true).order('id'));
