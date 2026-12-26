import { supabase } from './supabase';
import { leerCatalogo, PRODUCT_SELECT } from './catalogo';

function sortProducts(products) {
  return (products || []).sort((a, b) => {
    const fo = p => p?.subfamily?.family?.orden ?? 99;
    const so = p => p?.subfamily?.orden ?? 99;
    if (fo(a) !== fo(b)) return fo(a) - fo(b);
    if (so(a) !== so(b)) return so(a) - so(b);
    return (a.nombre || '').localeCompare(b.nombre || '', 'es');
  });
}

export async function fetchProducts() {
  if (!supabase) return [];
  try { return sortProducts(await leerCatalogo(supabase)); }
  catch (e) { console.error('[db] fetchProducts:', e.message); return []; }
}

export async function fetchFeaturedProduct() {
  if (!supabase) return null;
  const { data: mons } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('activo', true)
    .ilike('nombre', '%monstera%')
    .limit(1)
    .maybeSingle();
  if (mons) return mons;
  const { data: first } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('activo', true)
    .limit(1)
    .maybeSingle();
  return first || null;
}

export async function fetchPlantCareForProduct(productId) {
  if (!supabase || !productId) return null;
  const { data, error } = await supabase
    .from('plant_care')
    .select('*')
    .eq('product_id', productId)
    .limit(1)
    .maybeSingle();
  if (error) console.error('[db] fetchPlantCareForProduct:', error.message);
  return data || null;
}

export async function fetchProductWithCare(productId) {
  if (!supabase || !productId) return null;
  const { data, error } = await supabase
    .from('products')
    .select(`${PRODUCT_SELECT}, plant_care(*)`)
    .eq('id', productId)
    .single();
  if (error) console.error('[db] fetchProductWithCare:', error.message);
  return data;
}

export async function fetchEvents() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('activo', true)
    .gte('fecha', new Date().toISOString())
    .order('fecha');
  if (error) console.error('[db] fetchEvents:', error.message);
  return data || [];
}

export async function fetchOrders(customerId) {
  if (!supabase || !customerId) return [];
  const { data, error } = await supabase
    .from('ordenes')
    .select('*')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });
  if (error) console.error('[db] fetchOrders:', error.message);
  return data || [];
}

export async function fetchLoyaltyTransactions(customerId) {
  if (!supabase || !customerId) return [];
  const { data, error } = await supabase
    .from('loyalty_transactions')
    .select('*')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) console.error('[db] fetchLoyaltyTransactions:', error.message);
  return data || [];
}

export async function fetchPlantCare() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('plant_care')
    .select(`*, product:products(nombre, imagen_url, subfamily:product_subfamilies(nombre, family:product_families(nombre)))`)
    .order('id');
  if (error) console.error('[db] fetchPlantCare:', error.message);
  return data || [];
}

export async function fetchRelatedProducts(subfamilyId, excludeId, limit = 3) {
  if (!supabase || !subfamilyId) return [];
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('activo', true)
    .eq('subfamily_id', subfamilyId)
    .neq('id', excludeId)
    .limit(limit);
  if (error) console.error('[db] fetchRelatedProducts:', error.message);
  return data || [];
}

export async function fetchProductsByIds(ids) {
  if (!supabase || !ids?.length) return [];
  const { data, error } = await supabase.from('products').select(PRODUCT_SELECT).in('id', ids);
  if (error) console.error('[db] fetchProductsByIds:', error.message);
  return data || [];
}
