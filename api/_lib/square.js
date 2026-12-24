import crypto from 'node:crypto';

const BASE = 'https://connect.squareup.com/v2';
const VERSION = '2024-06-04';

export class ErrorSquare extends Error {
  constructor(mensaje, status, codigos) {
    super(mensaje);
    this.status = status;
    this.codigos = codigos;
  }
}

/** Cliente mínimo de Square. En las pruebas se cambia por uno falso. */
export function clienteSquare(token) {
  return async function sq(metodo, ruta, cuerpo) {
    const res = await fetch(`${BASE}${ruta}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${token}`, 'Square-Version': VERSION, 'Content-Type': 'application/json' },
      ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errores = data.errors || [];
      const detalle = errores.map((e) => e.detail || e.code).join('; ') || `error ${res.status}`;
      throw new ErrorSquare(`Square ${metodo} ${ruta.split('?')[0]}: ${detalle}`, res.status, errores.map((e) => e.code));
    }
    return data;
  };
}

/** Todos los objetos de un tipo, con todas las páginas. */
export async function leerCatalogo(sq, tipo) {
  const objetos = [];
  let cursor;
  do {
    const r = await sq('POST', '/catalog/search', { object_types: [tipo], limit: 1000, ...(cursor ? { cursor } : {}) });
    objetos.push(...(r.objects || []));
    cursor = r.cursor;
  } while (cursor);
  return objetos;
}

/**
 * Clave de repetición: el mismo envío dentro de los mismos 10 minutos lleva la misma clave,
 * así que dos pulsaciones seguidas del botón no crean dos veces el mismo artículo.
 */
export function claveRepeticion(contenido, ahora = Date.now()) {
  return crypto.createHash('sha256')
    .update(`${Math.floor(ahora / 600_000)}|${JSON.stringify(contenido)}`)
    .digest('hex').slice(0, 45);
}
