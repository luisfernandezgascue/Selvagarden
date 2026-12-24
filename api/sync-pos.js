// Supabase → Square: productos, clientes y descuentos de nivel.
// Sin { "aplicar": true } es un simulacro: dice qué cambiaría y no escribe nada.
import { createClient } from '@supabase/supabase-js';
import { administrador } from './_lib/admin.js';
import { clienteSquare } from './_lib/square.js';
import { sincronizarProductos, sincronizarClientes, sincronizarDescuentos } from './_lib/square-sync.js';

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY, SQUARE_ACCESS_TOKEN } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !SQUARE_ACCESS_TOKEN) {
    return res.status(500).json({ error: 'Falta configuración del servidor' });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
  if (!(await administrador(req, supabase))) return res.status(401).json({ error: 'No autorizado' });

  const aplicar = req.body?.aplicar === true;
  const contexto = { supabase, sq: clienteSquare(SQUARE_ACCESS_TOKEN), aplicar };

  // Una detrás de otra: Square atiende mal varias escrituras del catálogo a la vez.
  const resultado = { ok: true, simulacro: !aplicar };
  for (const [nombre, tarea] of [
    ['productos', sincronizarProductos], ['descuentos', sincronizarDescuentos], ['clientes', sincronizarClientes],
  ]) {
    try {
      resultado[nombre] = await tarea(contexto);
    } catch (e) {
      console.error('[sync-pos]', nombre, e.message);
      resultado.ok = false;
      resultado[nombre] = { error: e.message };
    }
  }
  return res.status(200).json(resultado);
}
