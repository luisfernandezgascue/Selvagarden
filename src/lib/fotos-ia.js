// Lo que se le dice al cliente sobre sus fotos con IA. Lo usan la app y el servidor, para que digan lo mismo.
const fotos = (n) => `${n} ${n === 1 ? 'foto' : 'fotos'}`;
export function textoSaldo(s) {
  if (!s) return '';
  switch (s.motivo) {
    case 'ok': return s.grupo === 'equipo' ? 'Eres del equipo: sin límite.' : `${s.quedan === 1 ? 'Te queda' : 'Te quedan'} ${fotos(s.quedan)} ${s.periodo === 'dia' ? 'hoy' : 'este mes'}.`;
    case 'dia': return `Has usado las ${fotos(s.maximo)} de hoy. Mañana tienes más.`;
    case 'mes': return `Has usado ${s.maximo === 1 ? 'tu foto' : `tus ${fotos(s.maximo)}`} de este mes. El día 1 tienes más, y con tu primera compra son 10 al día.`;
    case 'reservada': return 'Este mes, las fotos que quedan son para quien ya ha comprado. El mes que viene vuelven para todos.';
    case 'tienda': return 'Hoy ya no quedan fotos. Mañana hay más.';
    default: return 'Las fotos están en pausa por ahora.';
  }
}
export const hayFotos = (s) => s?.motivo === 'ok';
