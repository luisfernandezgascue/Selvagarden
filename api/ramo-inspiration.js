export const config = { maxDuration: 60 };

// El modelo se puede cambiar desde Vercel (variable CLAUDE_VISION_MODEL) sin tocar código.
const MODEL = process.env.CLAUDE_VISION_MODEL || 'claude-sonnet-5-6';
const MENSAJE_ERROR = 'Ahora mismo no podemos analizar tu ramo. Inténtalo de nuevo en unos minutos.';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY not configured' });
  }

  const { imageBase64, mimeType = 'image/jpeg' } = req.body || {};

  const systemPrompt = `Eres el florista experto de Selva Garden. Analiza este ramo floral e identifica: 1) Flores principales, 2) Follaje y complementos, 3) Estilo del arreglo, 4) Precio estimado en euros en España, 5) Si podemos hacerlo. Responde en espanol. Max 150 palabras. Escribe en texto plano, sin Markdown: nada de asteriscos ni almohadillas.`;

  try {
    const messages = imageBase64
      ? [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mimeType, data: imageBase64 } },
            { type: 'text', text: 'Analiza este ramo floral.' },
          ],
        }]
      : [{ role: 'user', content: '¿Puedes inspirarme con una propuesta de ramo floral?' }];

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2000, // incluye el razonamiento del modelo, no solo el texto
        output_config: { effort: 'low' },
        system: systemPrompt,
        messages,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      console.error('[ramo-inspiration] Claude API', response.status, MODEL, err.error?.message);
      return res.status(502).json({ error: MENSAJE_ERROR });
    }

    const data = await response.json();
    // La respuesta puede empezar con bloques de razonamiento: se leen solo los de texto.
    // La app la muestra como texto plano, así que se quitan las marcas de Markdown.
    const result = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('')
      .replace(/\*+/g, '').replace(/^#+ /gm, '').trim();
    if (!result) {
      console.error('[ramo-inspiration] Respuesta sin texto', MODEL, data.stop_reason);
      return res.status(502).json({ error: MENSAJE_ERROR });
    }
    return res.status(200).json({ result });
  } catch (e) {
    console.error('[ramo-inspiration]', e);
    return res.status(500).json({ error: MENSAJE_ERROR });
  }
}
