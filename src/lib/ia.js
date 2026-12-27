import { supabase } from './supabase';

/** Envía una foto a una función de IA con la sesión del cliente. Devuelve el texto y lo que necesita la planta, si lo dice. */
export async function consultarIA(ruta, foto) {
  const { data: { session } } = await supabase.auth.getSession();
  let res;
  try {
    res = await fetch(ruta, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({ imageBase64: foto.split(',')[1], mimeType: 'image/jpeg' }),
    });
  } catch { throw new Error('Se ha cortado la conexión. Inténtalo de nuevo.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.result) throw new Error(data.error || 'Ahora mismo no podemos analizar tu foto. Inténtalo de nuevo en unos minutos.');
  return { texto: data.result, necesita: Array.isArray(data.necesita) ? data.necesita : [] };
}
