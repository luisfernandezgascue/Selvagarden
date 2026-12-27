// Lo que comparten Diagnosticar e Inspirar Ramo: sesión, límite de consultas y lectura de la foto con la IA.
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { administrador } from './admin.js';
import { coste, avisarFotos } from './gasto.js';
import { textoSaldo } from '../../src/lib/fotos-ia.js';

// El modelo se puede cambiar desde Vercel (variable CLAUDE_VISION_MODEL) sin tocar código.
const MODEL = process.env.CLAUDE_VISION_MODEL || 'claude-sonnet-5-6';
const FOTO_MAX = 4_400_000; // Vercel no deja pasar más
const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export const MENSAJES = {
  sesion: 'Entra con tu cuenta para usar esta función.',
  foto: 'No se ha podido leer la foto. Prueba con otra.',
};

const fotoValida = (f, tipo) => typeof f === 'string' && f.length > 0 && f.length <= FOTO_MAX && TIPOS.includes(tipo) && /^[A-Za-z0-9+/]+=*$/.test(f);

async function quienEs(req, supabase) {
  const token = /^Bearer (.+)$/.exec(req.headers?.authorization || '')?.[1];
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  return error ? null : data?.user || null;
}

/** Un fallo de la IA, con lo que ha costado: 0 si no ha llegado a trabajar, null si no se sabe. */
const falloIA = (mensaje, cuesta) => Object.assign(new Error(mensaje), { coste: cuesta });

/** Pregunta a Claude con una foto. Devuelve texto plano, sin marcas de Markdown, y lo que ha costado en dólares. */
export async function preguntar({ system, pregunta, foto, tipo }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    signal: AbortSignal.timeout(50_000),
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2000, // incluye el razonamiento del modelo, no solo el texto
      output_config: { effort: 'low' },
      system,
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: tipo, data: foto } },
        { type: 'text', text: pregunta },
      ] }],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw falloIA(`Claude ${res.status} ${MODEL}: ${data.error?.message}`, 0);
  // La respuesta puede empezar con bloques de razonamiento: se leen solo los de texto.
  const texto = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')
    .replace(/\*+/g, '').replace(/^#+ /gm, '').trim();
  if (!texto) throw falloIA(`Respuesta sin texto ${MODEL}: ${data.stop_reason}`, coste(MODEL, data.usage));
  return { texto, coste: coste(MODEL, data.usage) };
}

/** Al acercarse al tope del mes se manda la foto más pequeña: cuesta un tercio menos. */
const encoger = async (foto, lado) => (await sharp(Buffer.from(foto, 'base64')).rotate().resize(lado, lado, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()).toString('base64');

const conectar = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

/**
 * Crea la función de Vercel.
 * funcion: con qué nombre se cuenta el uso. error: lo que ve el cliente si algo falla. leer: qué se le devuelve a la app a partir del texto.
 */
export function funcionConFoto({ funcion, system, pregunta, error, leer = (texto) => ({ result: texto }), db = conectar, ia = preguntar, avisar = avisarFotos }) {
  return async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
    const { SUPABASE_URL, SUPABASE_SERVICE_KEY, ANTHROPIC_API_KEY } = process.env;
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !ANTHROPIC_API_KEY) {
      console.error(`[${funcion}] falta configuración`);
      return res.status(500).json({ error });
    }

    const supabase = db();
    let contado = null; const cerrar = (cuesta, valida) => supabase.rpc('cerrar_foto_ia', { quien: contado.quien, que: funcion, cuando: contado.dia, costado: cuesta, valida });
    try {
      const user = await quienEs(req, supabase);
      if (!user) return res.status(401).json({ error: MENSAJES.sesion });

      let { imageBase64: foto, mimeType: tipo = 'image/jpeg' } = req.body || {};
      if (!fotoValida(foto, tipo)) return res.status(400).json({ error: MENSAJES.foto });

      // El reparto, el tope del mes y el botón de parar están en la base de datos (ia_ajustes).
      const equipo = Boolean(await administrador(req, supabase));
      const { data: saldo, error: fallo } = await supabase.rpc('pedir_foto_ia', { quien: user.id, que: funcion, equipo });
      if (fallo || !saldo) throw new Error(`uso: ${fallo?.message}`);
      if (saldo.motivo !== 'ok') return res.status(429).json({ error: textoSaldo(saldo), motivo: saldo.motivo });
      contado = { quien: user.id, dia: saldo.dia };

      if (saldo.lado < 2000) { foto = await encoger(foto, saldo.lado).catch(() => { throw falloIA('foto ilegible', 0); }); tipo = 'image/jpeg'; }
      const r = await ia({ system, pregunta, foto, tipo });
      const { data: gasto, error: sinCerrar } = await cerrar(r.coste, true);
      if (sinCerrar) console.error(`[${funcion}] coste:`, sinCerrar.message); else await avisar(supabase, gasto);
      return res.status(200).json(leer(r.texto));
    } catch (e) {
      console.error(`[${funcion}]`, e.message);
      if (contado) await cerrar(e.coste ?? null, false); // una consulta que falla no le gasta la foto al cliente
      return res.status(502).json({ error });
    }
  };
}
