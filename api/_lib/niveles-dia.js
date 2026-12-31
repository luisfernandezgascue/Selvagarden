// Una vez al día: lo comprado hace más de 12 meses deja de contar para el nivel. Va con la pasada de avisos y nunca la para.
import { ponerNota } from './venta-square.js';

/** Devuelve cuántos cambian de nivel. sq: cliente de Square, o null si no hay clave. */
export async function repasarNiveles(db, sq) {
  try {
    const { data, error } = await db.rpc('repasar_niveles'); if (error) throw new Error(error.message);
    const cambian = data || [];
    if (sq) for (let i = 0; i < cambian.length; i += 10) await Promise.all(cambian.slice(i, i + 10).map((c) => ponerNota(sq, c.square, c)));
    return cambian.length;
  } catch (e) { console.error('[niveles]', e.message); return 0; }
}
