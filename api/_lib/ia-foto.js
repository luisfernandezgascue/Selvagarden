// Lo que comparten Diagnosticar e Inspirar Ramo: sesión, límite de consultas y lectura de la foto con la IA.
import { createClient } from '@supabase/supabase-js';
import { administrador } from './admin.js';

// El modelo se puede cambiar desde Vercel (variable CLAUDE_VISION_MODEL) sin tocar código.
const MODEL = process.env.CLAUDE_VISION_MODEL || 'claude-sonnet-5-6';
const AL_DIA = Number(process.env.IA_AL_DIA) || 10;               // por cliente y función
const TOTAL_AL_DIA = Number(process.env.IA_TOTAL_AL_DIA) || 200;  // toda la tienda, entre las dos
const FOTO_MAX = 4_400_000; // Vercel no deja pasar más
const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export const MENSAJES = {
  sesion: 'Entra con tu cuenta para usar esta función.',
  foto: 'No se ha podido leer la foto. Prueba con otra.',
  cliente: `Has llegado a las ${AL_DIA} consultas de hoy. Mañana puedes seguir.`,
  tienda: 'Hoy hemos recibido muchas consultas y hemos llegado al máximo. Prueba mañana.',
};

const fotoValida = (f, tipo) => typeof f === 'string' && f.length > 0 && f.length <= FOTO_MAX && TIPOS.includes(tipo) && /^[A-Za-z0-9+/]+=*$/.test(f);

async function quienEs(req, supabase) {
  const token = /^Bearer (.+)$/.exec(req.headers?.authorization || '')?.[1];
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  return error ? null : data?.user || null;
}

/** Pregunta a Claude con una foto. Devuelve texto plano, sin marcas de Markdown. */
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
  if (!res.ok) throw new Error(`Claude ${res.status} ${MODEL}: ${data.error?.message}`);
  // La respuesta puede empezar con bloques de razonamiento: se leen solo los de texto.
  const texto = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')
    .replace(/\*+/g, '').replace(/^#+ /gm, '').trim();
  if (!texto) throw new Error(`Respuesta sin texto ${MODEL}: ${data.stop_reason}`);
  return texto;
}

const conectar = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

/**
 * Crea la función de Vercel.
 * funcion: con qué nombre se cuenta el uso. error: lo que ve el cliente si algo falla.
 */
export function funcionConFoto({ funcion, system, pregunta, error, db = conectar, ia = preguntar }) {
  return async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
    const { SUPABASE_URL, SUPABASE_SERVICE_KEY, ANTHROPIC_API_KEY } = process.env;
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !ANTHROPIC_API_KEY) {
      console.error(`[${funcion}] falta configuración`);
      return res.status(500).json({ error });
    }

    const supabase = db();
    let contado = null;
    try {
      const user = await quienEs(req, supabase);
      if (!user) return res.status(401).json({ error: MENSAJES.sesion });

      const { imageBase64: foto, mimeType: tipo = 'image/jpeg' } = req.body || {};
      if (!fotoValida(foto, tipo)) return res.status(400).json({ error: MENSAJES.foto });

      const equipo = await administrador(req, supabase);
      const { data: uso, error: fallo } = await supabase.rpc('anotar_uso_ia', {
        quien: user.id, que: funcion, maximo: equipo ? null : AL_DIA, maximo_total: equipo ? null : TOTAL_AL_DIA,
      });
      if (fallo) throw new Error(`uso: ${fallo.message}`);
      if (uso !== 'ok') return res.status(429).json({ error: MENSAJES[uso] || error });
      contado = user.id;

      return res.status(200).json({ result: await ia({ system, pregunta, foto, tipo }) });
    } catch (e) {
      console.error(`[${funcion}]`, e.message);
      if (contado) await supabase.rpc('devolver_uso_ia', { quien: contado, que: funcion }); // una consulta que falla no gasta
      return res.status(502).json({ error });
    }
  };
}
