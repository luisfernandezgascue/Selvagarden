import { supabase } from './supabase';

/** Identificadores de los productos guardados, el más reciente primero. */
export async function leerFavoritos(customerId) {
  if (!supabase || !customerId) return [];
  const { data, error } = await supabase.from('favoritos').select('product_id')
    .eq('customer_id', customerId).order('created_at', { ascending: false });
  if (error) { console.error('[favoritos] leer:', error.message); return []; }
  return data.map((f) => f.product_id);
}

/** true si se ha guardado el cambio. */
export async function cambiarFavorito(customerId, productId, poner) {
  if (!supabase || !customerId) return false;
  const { error } = poner
    ? await supabase.from('favoritos').insert({ customer_id: customerId, product_id: productId })
    : await supabase.from('favoritos').delete().eq('customer_id', customerId).eq('product_id', productId);
  if (!error || error.code === '23505') return true; // 23505: ya estaba guardado
  console.error('[favoritos] cambiar:', error.message);
  return false;
}
