// Habla con api/servicios.js. Los fallos llegan ya en español y se enseñan tal cual.
import { supabase } from './supabase';


export async function pedirServicio(accion, datos = {}) {
  const { data: { session } } = await supabase.auth.getSession(); let res;
  try { res = await fetch('/api/servicios', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ accion, ...datos }) }); } catch { throw new Error('No hay conexión. Inténtalo de nuevo.'); }
  const r = await res.json().catch(() => null); if (!res.ok || !r) throw new Error(r?.error || 'Ahora mismo no se puede. Prueba en unos minutos.'); return r;
}
