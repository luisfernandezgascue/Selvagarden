// Regalo de cumpleaños. Las reglas (30 días para recogerlo, uno al año) están en la base de datos: «estado_cumpleanos». Aquí solo se cuentan.
import { supabase } from './supabase.js';

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Los días que puede tener ese mes. Febrero, 29: quien nació ese día también cuenta. */
export const diasDelMes = (mes) => (Number(mes) === 2 ? 29 : [4, 6, 9, 11].includes(Number(mes)) ? 30 : 31);
/** «2027-04-13» → «13 de abril». */
export const diaYMes = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} de ${MESES[m - 1]}`; };

/** Lo que lee el cliente en Mi Tarjeta. */
export function textoCumpleanos(c) {
  if (!c || c.estado === 'sin_fecha') return { titulo: '¿Cuándo es tu cumpleaños?', texto: 'Ese día tendrás un regalo esperándote. Solo pedimos el día y el mes.' };
  const fecha = `${c.dia} de ${MESES[c.mes - 1]}`;
  if (c.estado === 'listo') return { titulo: 'Tu regalo te espera', texto: `Feliz cumpleaños. Enseña esta tarjeta en caja antes de que acabe el ${diaYMes(c.hasta)}.` };
  if (c.estado === 'sin_compra') return { titulo: 'Feliz cumpleaños', texto: `Tu regalo es tuyo en cuanto hagas una compra, hasta el ${diaYMes(c.hasta)}.` };
  if (c.estado === 'dado') return { titulo: 'Regalo recogido', texto: `Te lo dimos el ${diaYMes(c.dado_el)}. El próximo, el año que viene.` };
  return { titulo: 'Tu regalo de cumpleaños', texto: `Te espera el ${fecha}, y tienes 30 días más para recogerlo.` };
}

/** Lo que lee el equipo si no se puede entregar. */
export const MOTIVOS = {
  sin_socio: 'No hay ningún socio con ese número.', sin_compra: 'Le toca, pero aún no ha comprado nada en los últimos 12 meses.', sin_fecha: 'No ha puesto su cumpleaños en la app.',
  espera: 'Hoy no le toca: su cumpleaños no ha llegado o ya han pasado los 30 días.', dado: 'Ya recogió su regalo.', nada: 'No hay nada que deshacer.',
};

const pedir = async (funcion, datos) => { const { data, error } = await supabase.rpc(funcion, datos); if (error) throw new Error(error.message); return data; };
export const miCumpleanos = () => pedir('mi_cumpleanos');
/** Sin día ni mes, la quita. */
export const ponerCumpleanos = (dia = null, mes = null) => pedir('poner_cumpleanos', { el_dia: dia, el_mes: mes });
export const regalosDeHoy = () => pedir('regalos_cumpleanos_hoy');
export const entregarRegalo = (socio, deshacer = false) => pedir('entregar_regalo_cumpleanos', { el_socio: socio, deshacer });
