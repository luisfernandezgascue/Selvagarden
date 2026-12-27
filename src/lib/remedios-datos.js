import { supabase } from './supabase';
import { CAMPOS_PRODUCTO } from './catalogo';

const SUBFAMILIA = 'subfamily:product_subfamilies(id, nombre, slug, codigo, orden, family:product_families(id, nombre, slug, codigo, orden))';
let guardado = null; // se pide una vez, y solo si hace falta enseñar algo

/** Lo que puede hacer falta tras un diagnóstico: tierra, macetas, abono y tres cosas sueltas que se buscan por su nombre. */
export function leerRemedios() {
  guardado ||= (async () => {
    const [t, s] = await Promise.all([
      supabase.from('producto_etiquetas').select(`tipo, estilo, lugares, diametro_cm, litros, producto:products(${CAMPOS_PRODUCTO}, ${SUBFAMILIA})`).in('tipo', ['maceta', 'sustrato', 'abono']),
      supabase.from('products').select(`${CAMPOS_PRODUCTO}, ${SUBFAMILIA}`).eq('activo', true).or('nombre.ilike.tijera*,nombre.ilike.regadera*,nombre.ilike.perlita*'),
    ]);
    const error = t.error || s.error; if (error) throw new Error(error.message);
    return [...t.data.filter((x) => x.producto).map(({ producto, ...x }) => ({ ...producto, ...x, diametro_cm: Number(x.diametro_cm) || null, litros: Number(x.litros) || null })), ...s.data];
  })().catch((e) => { guardado = null; throw e; });
  return guardado;
}
