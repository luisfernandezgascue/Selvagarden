import { supabase } from './supabase';
import { leerCatalogoDiseno } from './diseno-datos';

export const cargarCatalogoDiseno = () => leerCatalogoDiseno(supabase);

export async function listarDisenos(customerId) {
  if (!supabase || !customerId) return [];
  const { data, error } = await supabase.from('disenos').select('id, created_at, respuestas, resultado')
    .eq('customer_id', customerId).eq('estado', 'lista').order('created_at', { ascending: false }).limit(20);
  if (error) { console.error('[disenos] listar:', error.message); return []; }
  return data;
}

export async function guardarDiseno(id, resultado) {
  const { error } = await supabase.from('disenos').update({ resultado }).eq('id', id);
  if (error) console.error('[disenos] guardar:', error.message);
}

export async function pedirDiseno(respuestas, fotos) {
  const { data: { session } } = await supabase.auth.getSession();
  let res;
  try {
    res = await fetch('/api/disenar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({ respuestas, fotos: fotos.map((f) => f.split(',')[1]) }),
    });
  } catch { throw new Error('Se ha cortado la conexión. Mira en «Tus diseños» antes de repetir: puede que ya esté hecho.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'No hemos podido preparar tu diseño. Inténtalo de nuevo en unos minutos.');
  return data;
}
